import { useState, useEffect } from 'react';
import { supabase, Game, Team } from '../lib/supabase';
import { Scale, RefreshCw, Printer } from 'lucide-react';

interface OverlapBracketProps {
  entry1: string;
  entry2: string;
  bannerYear?: string;
}

interface EspnTeamMeta {
  id: string;
  color: string;
  defaultLogo: string;
  darkLogo: string;
}

const normalizeName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’.]/g, '')
    .trim()
    .toLowerCase();

const TEAM_ALIASES: Record<string, string[]> = {
  'miami (fl)': ['miami', 'miami (fl)'],
  miami: ['miami', 'miami (fl)'],
  'appalachian state': ['app state', 'appalachian state'],
  umass: ['massachusetts', 'umass'],
  uconn: ['uconn', 'connecticut'],
  'ul monroe': ['ul monroe', 'louisiana monroe', 'louisiana-monroe'],
  'southern miss': ['southern miss', 'southern mississippi'],
  'ole miss': ['ole miss', 'mississippi'],
  fiu: ['fiu', 'florida international'],
  ucf: ['ucf', 'central florida'],
};

const TEAM_COLOR_OVERRIDES: Record<string, string> = {
  'wake forest': '#000000',
  colorado: '#000000',
  purdue: '#000000',
  vanderbilt: '#000000',
  ucf: '#000000',
  army: '#000000',
  'georgia tech': '#003057',
};

let cachedEspnDirectory: Record<string, EspnTeamMeta> | null = null;

async function fetchEspnTeamDirectory(): Promise<Record<string, EspnTeamMeta>> {
  if (cachedEspnDirectory) return cachedEspnDirectory;

  try {
    const res = await fetch(
      'https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams?limit=750'
    );
    const json = await res.json();
    const rawTeams = json?.sports?.[0]?.leagues?.[0]?.teams || [];
    const dir: Record<string, EspnTeamMeta> = {};

    for (const entry of rawTeams) {
      const t = entry?.team;
      if (!t?.id) continue;

      const logos = t.logos || [];
      const rawDefault =
        logos.find((l: { rel?: string[]; href?: string }) => l.rel?.includes('default'))?.href ||
        logos[0]?.href ||
        `https://a.espncdn.com/i/teamlogos/ncaa/500/${t.id}.png`;
      const rawDark =
        logos.find((l: { rel?: string[]; href?: string }) => l.rel?.includes('dark'))?.href ||
        rawDefault;

      const defaultLogo = String(rawDefault).replace(/^http:\/\//i, 'https://');
      const darkLogo = String(rawDark).replace(/^http:\/\//i, 'https://');
      const color = t.color ? `#${String(t.color).replace('#', '')}` : '#1e293b';

      const meta: EspnTeamMeta = {
        id: String(t.id),
        color,
        defaultLogo,
        darkLogo,
      };

      const keys = [t.location, t.shortDisplayName, t.displayName]
        .filter(Boolean)
        .map((k: string) => normalizeName(k));

      for (const k of keys) {
        if (!dir[k]) dir[k] = meta;
      }
    }

    cachedEspnDirectory = dir;
    return dir;
  } catch {
    return {};
  }
}

function getTeamMeta(teamName: string, dir: Record<string, EspnTeamMeta>): EspnTeamMeta | null {
  const norm = normalizeName(teamName);
  const overrideColor = TEAM_COLOR_OVERRIDES[norm];

  let base: EspnTeamMeta | null = dir[norm] || null;
  if (!base) {
    const aliases = TEAM_ALIASES[norm];
    if (aliases) {
      for (const alias of aliases) {
        if (dir[alias]) {
          base = dir[alias];
          break;
        }
      }
    }
  }

  if (!base) return null;
  return overrideColor ? { ...base, color: overrideColor } : base;
}

export default function OverlapBracket({ entry1, entry2 }: OverlapBracketProps) {
  const [games, setGames] = useState<Game[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [picks1, setPicks1] = useState<Map<string, string>>(new Map());
  const [picks2, setPicks2] = useState<Map<string, string>>(new Map());
  const [espnDir, setEspnDir] = useState<Record<string, EspnTeamMeta>>({});
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    loadData();
    fetchEspnTeamDirectory().then(setEspnDir);
  }, [entry1, entry2]);

  const loadData = async () => {
    setLoading(true);
    await fetchData();
    setLoading(false);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchData();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const fetchData = async () => {
    try {
      const [gamesRes, teamsRes, p1Res, p2Res] = await Promise.all([
        supabase.from('games').select('*').order('round').order('game_number'),
        supabase.from('teams').select('*'),
        supabase.from('picks').select('*').eq('user_name', entry1.trim()),
        supabase.from('picks').select('*').eq('user_name', entry2.trim()),
      ]);

      if (gamesRes.error) throw gamesRes.error;
      if (teamsRes.error) throw teamsRes.error;

      const uniqueGameMap = new Map<string, Game>();
      (gamesRes.data || []).forEach((g) => {
        const key = `${g.round}-${g.game_number}`;
        if (!uniqueGameMap.has(key)) uniqueGameMap.set(key, g);
      });
      setGames(Array.from(uniqueGameMap.values()));

      const loadedTeams = teamsRes.data || [];
      loadedTeams.sort((a, b) => (Number(a.rank || a.seed) || 0) - (Number(b.rank || b.seed) || 0));
      setTeams(loadedTeams);

      const p1Map = new Map<string, string>();
      const p2Map = new Map<string, string>();

      (p1Res.data || []).forEach((pick) => p1Map.set(pick.game_id, pick.picked_team_id));
      (p2Res.data || []).forEach((pick) => p2Map.set(pick.game_id, pick.picked_team_id));

      if (p2Map.size === 0 && p1Map.size > 0) {
        p1Map.forEach((val, key) => p2Map.set(key, val));
      }

      setPicks1(p1Map);
      setPicks2(p2Map);
    } catch (err) {
      console.error('Error loading overlap data:', err);
    }
  };

  const getTeamById = (id: string | undefined): Team | null => teams.find((t) => t.id === id) || null;
  const getTeamByRank = (rankNum: number): Team | null => teams.find((t) => Number(t.rank || t.seed) === Number(rankNum)) || null;
  const getGame = (round: number, gameNumber: number): Game | undefined => games.find((g) => g.round === round && g.game_number === gameNumber);

  if (loading && games.length === 0) {
    return <div className="bg-[#0b1b3d] rounded-2xl p-8 text-center text-blue-200 text-sm border border-blue-900/60">Loading overlap comparison...</div>;
  }

  const r1g1 = getGame(1, 1); const r1g2 = getGame(1, 2);
  const r1g3 = getGame(1, 3); const r1g4 = getGame(1, 4);

  const r2g1 = getGame(2, 1); const r2g2 = getGame(2, 2);
  const r2g3 = getGame(2, 3); const r2g4 = getGame(2, 4);

  const r3g1 = getGame(3, 1); const r3g2 = getGame(3, 2);
  const r4g1 = getGame(4, 1);

  const s1 = getTeamByRank(1); const s2 = getTeamByRank(2);
  const s3 = getTeamByRank(3); const s4 = getTeamByRank(4);
  const s5 = getTeamByRank(5); const s6 = getTeamByRank(6);
  const s7 = getTeamByRank(7); const s8 = getTeamByRank(8);
  const s9 = getTeamByRank(9); const s10 = getTeamByRank(10);
  const s11 = getTeamByRank(11); const s12 = getTeamByRank(12);

  const w1_r1g1 = getTeamById(r1g1 ? picks1.get(r1g1.id) : undefined); const w2_r1g1 = getTeamById(r1g1 ? picks2.get(r1g1.id) : undefined);
  const w1_r1g2 = getTeamById(r1g2 ? picks1.get(r1g2.id) : undefined); const w2_r1g2 = getTeamById(r1g2 ? picks2.get(r1g2.id) : undefined);
  const w1_r1g3 = getTeamById(r1g3 ? picks1.get(r1g3.id) : undefined); const w2_r1g3 = getTeamById(r1g3 ? picks2.get(r1g3.id) : undefined);
  const w1_r1g4 = getTeamById(r1g4 ? picks1.get(r1g4.id) : undefined); const w2_r1g4 = getTeamById(r1g4 ? picks2.get(r1g4.id) : undefined);

  const w1_r2g1 = getTeamById(r2g1 ? picks1.get(r2g1.id) : undefined); const w2_r2g1 = getTeamById(r2g1 ? picks2.get(r2g1.id) : undefined);
  const w1_r2g2 = getTeamById(r2g2 ? picks1.get(r2g2.id) : undefined); const w2_r2g2 = getTeamById(r2g2 ? picks2.get(r2g2.id) : undefined);
  const w1_r2g3 = getTeamById(r2g3 ? picks1.get(r2g3.id) : undefined); const w2_r2g3 = getTeamById(r2g3 ? picks2.get(r2g3.id) : undefined);
  const w1_r2g4 = getTeamById(r2g4 ? picks1.get(r2g4.id) : undefined); const w2_r2g4 = getTeamById(r2g4 ? picks2.get(r2g4.id) : undefined);

  const w1_r3g1 = getTeamById(r3g1 ? picks1.get(r3g1.id) : undefined); const w2_r3g1 = getTeamById(r3g1 ? picks2.get(r3g1.id) : undefined);
  const w1_r3g2 = getTeamById(r3g2 ? picks1.get(r3g2.id) : undefined); const w2_r3g2 = getTeamById(r3g2 ? picks2.get(r3g2.id) : undefined);

  const champ1 = getTeamById(r4g1 ? picks1.get(r4g1.id) : undefined);
  const champ2 = getTeamById(r4g1 ? picks2.get(r4g1.id) : undefined);

  let totalCompared = 0;
  let matchingCount = 0;

  games.forEach((game) => {
    const p1 = getTeamById(picks1.get(game.id));
    const p2 = getTeamById(picks2.get(game.id));
    if (p1 && p2) {
      totalCompared++;
      if (p1.id === p2.id) matchingCount++;
    }
  });

  const agreementPct = totalCompared > 0 ? Math.round((matchingCount / totalCompared) * 100) : 0;
  const slotW = 190;
  const slotH = 34;
  const colX = [25, 255, 485, 715];
  const champX = 945;

  const SingleCard = ({ team, badgeText, badgeColor }: { team: Team; badgeText?: string; badgeColor?: string }) => {
    const meta = getTeamMeta(team.name, espnDir);
    return (
      <div className="w-full h-full flex items-stretch overflow-hidden rounded border border-slate-700 bg-slate-900 shadow-xs">
        <span className="w-7 flex-shrink-0 bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center">
          {team.rank || team.seed}
        </span>
        <span
          className="w-8 flex-shrink-0 flex items-center justify-center p-1"
          style={{ backgroundColor: meta?.color || '#334155' }}
        >
          {meta ? (
            <img src={meta.darkLogo} alt={team.name} className="w-full h-full object-contain" />
          ) : (
            <span className="text-[10px] font-black text-white">{team.name.slice(0, 2).toUpperCase()}</span>
          )}
        </span>
        <span className="flex-1 flex items-center justify-between px-2 text-[11px] font-black uppercase tracking-tight text-white truncate">
          <span className="truncate">{team.name}</span>
          {badgeText && (
            <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ml-1 flex-shrink-0 ${badgeColor || 'bg-blue-600 text-white'}`}>
              {badgeText}
            </span>
          )}
        </span>
      </div>
    );
  };

  const OverlapSlot = ({ x, y, team1, team2, fixedTeam }: { x: number; y: number; team1?: Team | null; team2?: Team | null; fixedTeam?: Team | null }) => {
    if (fixedTeam) {
      return (
        <foreignObject x={x} y={y - slotH / 2} width={slotW} height={slotH}>
          <SingleCard team={fixedTeam} />
        </foreignObject>
      );
    }

    const isAgree = team1 && team2 && team1.id === team2.id;
    const t1 = team1 || null;
    const t2 = team2 || null;

    if (isAgree && t1) {
      return (
        <foreignObject x={x} y={y - slotH / 2} width={slotW} height={slotH}>
          <SingleCard team={t1} badgeText="✓ #1 & #2" badgeColor="bg-emerald-600 text-white" />
        </foreignObject>
      );
    }

    if (t1 || t2) {
      return (
        <foreignObject x={x} y={y - 28} width={slotW} height={58}>
          <div className="w-full h-full flex flex-col justify-between">
            <div className="h-[27px]">
              {t1 ? <SingleCard team={t1} badgeText="#1" badgeColor="bg-blue-600 text-white" /> : <div className="h-full rounded bg-slate-200" />}
            </div>
            <div className="h-[27px]">
              {t2 ? <SingleCard team={t2} badgeText="#2" badgeColor="bg-amber-600 text-white" /> : <div className="h-full rounded bg-slate-200" />}
            </div>
          </div>
        </foreignObject>
      );
    }

    return (
      <foreignObject x={x} y={y - slotH / 2} width={slotW} height={slotH}>
        <div className="w-full h-full flex items-center px-3 rounded bg-slate-100 border border-slate-300 text-xs text-slate-400 italic">
          TBD
        </div>
      </foreignObject>
    );
  };

  const renderConnector = (x1: number, y1: number, y2: number, nextX: number) => {
    const startX = x1 + slotW;
    const connectorX = startX + 20;
    const midY = (y1 + y2) / 2;
    const r = 10;
    return (
      <path
        d={`M ${startX} ${y1} H ${connectorX - r} Q ${connectorX} ${y1} ${connectorX} ${y1 + r} V ${midY - r} Q ${connectorX} ${midY} ${connectorX + r} ${midY} H ${nextX} M ${startX} ${y2} H ${connectorX - r} Q ${connectorX} ${y2} ${connectorX} ${y2 - r} V ${midY + r} Q ${connectorX} ${midY} ${connectorX + r} ${midY} H ${nextX}`}
        fill="none"
        stroke="#334155"
        strokeWidth="2"
        strokeLinecap="round"
      />
    );
  };

  return (
    <div
      id="overlap-bracket"
      className="bg-[#0b1b3d] rounded-2xl shadow-2xl p-4 sm:p-7 border-2 border-amber-400 text-slate-100 mt-10 print:bg-white print:text-black print:border-none print:shadow-none print:p-0 print:m-0 print:block print:w-full print:break-inside-avoid print:break-before-page"
    >
      <style type="text/css" media="print">
        {`
          @page { size: landscape; margin: 0.25in; }
          html, body {
            background: white !important;
            color: black !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            min-height: 0 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          header, nav, footer { display: none !important; }
          #overlap-bracket {
            page-break-before: always !important;
            break-before: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .overlap-print-svg {
            width: 100% !important;
            height: auto !important;
            max-height: 7.0in !important;
            display: block !important;
            margin: 0 auto !important;
          }
        `}
      </style>

      {/* Screen Header (hidden on print) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 mb-6 border-b border-blue-900/80 print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-400 flex-shrink-0">
            <Scale className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight font-['Barlow_Condensed']">
                CFP OVERLAP COMPARISON
              </h2>
              <span className="text-xs font-black bg-amber-500 text-slate-950 px-2.5 py-0.5 rounded-full uppercase">
                Bracket #1 vs. #2
              </span>
            </div>
            <p className="text-xs text-blue-200 mt-0.5">
              Green <span className="text-emerald-400 font-bold">✓ #1 & #2</span> = identical picks. Split rows = your divergent hedges.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={handleRefresh} disabled={isRefreshing} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-800/80 hover:bg-blue-700 text-blue-100 border border-blue-600 rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>

        <div className="bg-[#07132c] border border-blue-900/80 px-4 py-2 rounded-xl text-center flex-shrink-0">
          <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider font-['Barlow_Condensed']">Agreement Rate</div>
          <div className="text-xl font-black text-white">{agreementPct}% Match</div>
          <div className="text-[10px] text-blue-300">{matchingCount} of {totalCompared} picks identical</div>
        </div>
      </div>

      {/* Compact Print-Only Title */}
      <div className="hidden print:block text-center text-base font-black uppercase tracking-wide text-slate-900 mb-1">
        CFP Bracket Comparison — {entry1} vs. {entry2}
      </div>

      {/* Helpful Mobile Swipe Banner */}
      <div className="sm:hidden text-center text-[11px] font-bold text-amber-300 bg-amber-950/60 border border-amber-500/30 rounded-lg py-1 px-2 mb-2 print:hidden">
        👈 Swipe horizontally to view full comparison 👉
      </div>

      <div className="w-full bg-slate-50 rounded-xl p-3 sm:p-5 overflow-x-auto touch-pan-x shadow-inner border border-gray-300 text-slate-900 print:bg-white print:border-none print:shadow-none print:p-0 print:m-0 print:overflow-visible">
        <div className="w-[1060px] min-w-[1060px] print:w-full print:min-w-0">
          <svg className="overlap-print-svg w-full h-auto block" viewBox="0 0 1160 930" preserveAspectRatio="xMidYMid meet">
            {['FIRST ROUND', 'QUARTERFINALS', 'SEMIFINALS', 'CHAMPIONSHIP'].map((title, idx) => (
              <g key={idx}>
                <rect x={colX[idx]} y={16} width={slotW} height={32} rx={16} fill="#ffffff" stroke="#f59e0b" strokeWidth="2" />
                <text x={colX[idx] + slotW / 2} y={33} textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="900" letterSpacing="0.3" alignmentBaseline="middle">{title}</text>
              </g>
            ))}

            <g transform="translate(0, 60)">
              {/* Top Half */}
              <OverlapSlot x={colX[0]} y={110} fixedTeam={s8} />
              <OverlapSlot x={colX[0]} y={190} fixedTeam={s9} />
              {renderConnector(colX[0], 110, 190, colX[1])}

              <OverlapSlot x={colX[1]} y={70} fixedTeam={s1} />
              <OverlapSlot x={colX[1]} y={150} team1={w1_r1g1} team2={w2_r1g1} />
              {renderConnector(colX[1], 70, 150, colX[2])}

              <OverlapSlot x={colX[0]} y={310} fixedTeam={s5} />
              <OverlapSlot x={colX[0]} y={390} fixedTeam={s12} />
              {renderConnector(colX[0], 310, 390, colX[1])}

              <OverlapSlot x={colX[1]} y={270} fixedTeam={s4} />
              <OverlapSlot x={colX[1]} y={350} team1={w1_r1g2} team2={w2_r1g2} />
              {renderConnector(colX[1], 270, 350, colX[2])}

              {/* Semifinal 1 */}
              <OverlapSlot x={colX[2]} y={110} team1={w1_r2g1} team2={w2_r2g1} />
              <OverlapSlot x={colX[2]} y={310} team1={w1_r2g2} team2={w2_r2g2} />
              {renderConnector(colX[2], 110, 310, colX[3])}

              {/* Bottom Half */}
              <OverlapSlot x={colX[0]} y={550} fixedTeam={s6} />
              <OverlapSlot x={colX[0]} y={630} fixedTeam={s11} />
              {renderConnector(colX[0], 550, 630, colX[1])}

              <OverlapSlot x={colX[1]} y={510} fixedTeam={s3} />
              <OverlapSlot x={colX[1]} y={590} team1={w1_r1g3} team2={w2_r1g3} />
              {renderConnector(colX[1], 510, 590, colX[2])}

              <OverlapSlot x={colX[0]} y={750} fixedTeam={s7} />
              <OverlapSlot x={colX[0]} y={830} fixedTeam={s10} />
              {renderConnector(colX[0], 750, 830, colX[1])}

              <OverlapSlot x={colX[1]} y={710} fixedTeam={s2} />
              <OverlapSlot x={colX[1]} y={790} team1={w1_r1g4} team2={w2_r1g4} />
              {renderConnector(colX[1], 710, 790, colX[2])}

              {/* Semifinal 2 */}
              <OverlapSlot x={colX[2]} y={550} team1={w1_r2g3} team2={w2_r2g3} />
              <OverlapSlot x={colX[2]} y={750} team1={w1_r2g4} team2={w2_r2g4} />
              {renderConnector(colX[2], 550, 750, colX[3])}

              {/* Championship Matchup Comparison */}
              <OverlapSlot x={colX[3]} y={210} team1={w1_r3g1} team2={w2_r3g1} />
              <OverlapSlot x={colX[3]} y={650} team1={w1_r3g2} team2={w2_r3g2} />
              {renderConnector(colX[3], 210, 650, champX)}

              {/* Center Branding */}
              <text x={colX[3] + slotW / 2} y={425} textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="900" letterSpacing="1">CFP NATIONAL</text>
              <text x={colX[3] + slotW / 2} y={445} textAnchor="middle" fill="#d97706" fontSize="16" fontWeight="900" letterSpacing="1">CHAMPIONSHIP</text>

              {/* National Champion Comparison */}
              <text x={champX + slotW / 2} y={395} textAnchor="middle" fill="#d97706" fontSize="13" fontWeight="900" letterSpacing="0.8">🏆 CHAMPION PICK</text>
              <OverlapSlot x={champX} y={430} team1={champ1} team2={champ2} />
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
