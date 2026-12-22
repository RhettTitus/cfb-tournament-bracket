import { useState, useEffect } from 'react';
import { supabase, Game, Team } from '../lib/supabase';
import { Scale, RefreshCw, Printer, Check, X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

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

type PickStatus = 'won' | 'lost' | 'alive' | 'none';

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

function getPickStatus(
  game: Game | undefined,
  teamId: string | undefined,
  eliminatedTeamIds: Set<string>
): PickStatus {
  if (!game || !teamId) return 'none';
  if (game.winner_id) {
    return game.winner_id === teamId ? 'won' : 'lost';
  }
  if (eliminatedTeamIds.has(teamId)) {
    return 'lost';
  }
  return 'alive';
}

export default function OverlapBracket({ entry1, entry2 }: OverlapBracketProps) {
  const [games, setGames] = useState<Game[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [picks1, setPicks1] = useState<Map<string, string>>(new Map());
  const [picks2, setPicks2] = useState<Map<string, string>>(new Map());
  const [espnDir, setEspnDir] = useState<Record<string, EspnTeamMeta>>({});
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);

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

  const eliminatedTeamIds = new Set<string>();
  games.forEach((g) => {
    if (g.winner_id) {
      if (g.team1_id && g.team1_id !== g.winner_id) eliminatedTeamIds.add(g.team1_id);
      if (g.team2_id && g.team2_id !== g.winner_id) eliminatedTeamIds.add(g.team2_id);
    }
  });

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

  const CleanCard = ({
    team,
    game,
  }: {
    team: Team;
    game?: Game;
  }) => {
    const meta = getTeamMeta(team.name, espnDir);
    const status: PickStatus = game ? getPickStatus(game, team.id, eliminatedTeamIds) : 'none';
    const isWon = status === 'won';
    const isLost = status === 'lost';

    let borderClass = 'border-slate-700';
    let textClass = 'text-white';
    let cardBg = 'bg-slate-900';
    let opacity = '';

    if (isWon) {
      borderClass = 'border-emerald-500 ring-1 ring-emerald-500/50';
      textClass = 'text-emerald-300';
      cardBg = 'bg-slate-950';
    } else if (isLost) {
      borderClass = 'border-red-500/90 ring-1 ring-red-500/40';
      textClass = 'line-through decoration-red-500 decoration-2 text-red-300';
      cardBg = 'bg-slate-950';
      opacity = 'opacity-80';
    }

    return (
      <div className={`w-full h-full flex items-stretch overflow-hidden rounded border-2 ${borderClass} ${cardBg} ${opacity} shadow-xs`}>
        <span
          className={`w-7 flex-shrink-0 font-black text-xs flex items-center justify-center ${
            isLost ? 'bg-red-900 text-red-200' : isWon ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'
          }`}
        >
          {team.rank || team.seed}
        </span>
        <span
          className="w-8 flex-shrink-0 flex items-center justify-center p-1"
          style={{ backgroundColor: meta?.color || '#334155' }}
        >
          {meta ? (
            <img src={meta.darkLogo} alt={team.name} className={`w-full h-full object-contain ${isLost ? 'grayscale' : ''}`} />
          ) : (
            <span className="text-[10px] font-black text-white">{team.name.slice(0, 2).toUpperCase()}</span>
          )}
        </span>
        <span className={`flex-1 flex items-center justify-between px-2 text-[11.5px] font-black uppercase tracking-tight ${textClass} truncate`}>
          <span className="truncate">{team.name}</span>
          {isWon && <Check className="w-3.5 h-3.5 text-emerald-400 ml-1 flex-shrink-0" />}
          {isLost && <X className="w-3.5 h-3.5 text-red-400 ml-1 flex-shrink-0" />}
        </span>
      </div>
    );
  };

  const OverlapSlot = ({
    x,
    y,
    team1,
    team2,
    fixedTeam,
    game,
    label,
  }: {
    x: number;
    y: number;
    team1?: Team | null;
    team2?: Team | null;
    fixedTeam?: Team | null;
    game?: Game;
    label?: string;
  }) => {
    if (fixedTeam) {
      return (
        <>
          {label && (
            <div
              style={{ left: `${x}px`, top: `${y - slotH / 2 - 15}px` }}
              className="absolute text-[9px] font-extrabold text-slate-500 tracking-wider uppercase leading-none select-none pointer-events-none"
            >
              {label}
            </div>
          )}
          <div style={{ left: `${x}px`, top: `${y - slotH / 2}px`, width: `${slotW}px`, height: `${slotH}px` }} className="absolute">
            <CleanCard team={fixedTeam} game={game} />
          </div>
        </>
      );
    }

    const isAgree = team1 && team2 && team1.id === team2.id;
    const t1 = team1 || null;
    const t2 = team2 || null;

    if (isAgree && t1) {
      return (
        <div style={{ left: `${x}px`, top: `${y - slotH / 2}px`, width: `${slotW}px`, height: `${slotH}px` }} className="absolute">
          <CleanCard team={t1} game={game} />
        </div>
      );
    }

    if (t1 || t2) {
      return (
        <div style={{ left: `${x}px`, top: `${y - 42}px`, width: `${slotW}px` }} className="absolute z-10">
          <div>
            <div className="mb-0.5">
              <span className="inline-block bg-blue-700 text-white font-black text-[9.5px] px-2 py-0.5 rounded shadow-xs uppercase tracking-wider">
                Bracket #1 Pick
              </span>
            </div>
            <div style={{ width: `${slotW}px`, height: `${slotH}px` }}>
              {t1 ? <CleanCard team={t1} game={game} /> : <div className="h-full rounded bg-slate-200" />}
            </div>
          </div>

          <div className="mt-2.5">
            <div className="mb-0.5">
              <span className="inline-block bg-orange-600 text-white font-black text-[9.5px] px-2 py-0.5 rounded shadow-xs uppercase tracking-wider">
                Bracket #2 Pick
              </span>
            </div>
            <div style={{ width: `${slotW}px`, height: `${slotH}px` }}>
              {t2 ? <CleanCard team={t2} game={game} /> : <div className="h-full rounded bg-slate-200" />}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div style={{ left: `${x}px`, top: `${y - slotH / 2}px`, width: `${slotW}px`, height: `${slotH}px` }} className="absolute">
        <div className="w-full h-full flex items-center px-3 rounded bg-slate-100 border border-slate-300 text-xs text-slate-400 italic">
          TBD
        </div>
      </div>
    );
  };

  const renderConnector = (x1: number, y1: number, y2: number) => {
    const startX = x1 + slotW;
    const nextX = x1 + slotW + 40;
    const connectorX = startX + 20;
    const midY = (y1 + y2) / 2;
    const r = 10;
    return (
      <path
        d={`M ${startX} ${y1} H ${connectorX - r} Q ${connectorX} ${y1} ${connectorX} ${y1 + r} V ${midY - r} Q ${connectorX} ${midY} ${connectorX + r} ${midY} H ${nextX} M ${startX} ${y2} H ${connectorX - r} Q ${connectorX} ${y2} ${connectorX} ${y2 - r} V ${midY + r} Q ${connectorX} ${midY} ${connectorX + r} ${midY} H ${nextX}`}
        fill="none"
        stroke="#334155"
        strokeWidth="2.5"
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
          .overlap-print-canvas {
            zoom: 0.74 !important;
            margin: 0 auto !important;
          }
        `}
      </style>

      {/* Screen Header */}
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
              Single card = agreed pick. Split cards with <span className="text-blue-300 font-bold">Bracket #1 Pick</span> & <span className="text-orange-300 font-bold">Bracket #2 Pick</span> = your divergent hedges.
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

      {/* Helpful Mobile Zoom & Swipe Controls */}
      <div className="flex items-center justify-between bg-amber-950/60 border border-amber-500/30 rounded-lg py-1.5 px-3 mb-2 print:hidden">
        <span className="text-[11px] font-bold text-amber-300">
          🔍 Zoom / Swipe to view comparison:
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoomScale((prev) => Math.max(0.6, prev - 0.15))}
            className="px-2 py-0.5 bg-amber-500 text-slate-950 font-black rounded text-xs cursor-pointer hover:bg-amber-400"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5 inline" />
          </button>
          <span className="text-xs font-mono font-bold text-amber-300 w-11 text-center">
            {Math.round(zoomScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoomScale((prev) => Math.min(1.4, prev + 0.15))}
            className="px-2 py-0.5 bg-amber-500 text-slate-950 font-black rounded text-xs cursor-pointer hover:bg-amber-400"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5 inline" />
          </button>
          <button
            type="button"
            onClick={() => setZoomScale(1)}
            className="px-2 py-0.5 bg-slate-800 text-slate-200 font-bold rounded text-xs cursor-pointer hover:bg-slate-700 ml-1"
            title="Reset Zoom"
          >
            <RotateCcw className="w-3.5 h-3.5 inline" />
          </button>
        </div>
      </div>

      {/* 1:1 Pixel-Matched HTML + SVG Overlay Bracket with Zoom Controls */}
      <div className="w-full bg-slate-50 rounded-xl p-2 sm:p-4 shadow-inner border border-gray-300 text-slate-900 print:bg-white print:border-none print:shadow-none print:p-0 print:m-0">
        <div className="w-full overflow-x-auto touch-pan-x pb-2 print:overflow-visible">
          <div
            style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top left', transition: 'transform 0.15s ease-out' }}
            className="overlap-print-canvas relative w-[1160px] h-[930px] mx-auto select-none"
          >

            <svg
              width={1160}
              height={930}
              viewBox="0 0 1160 930"
              className="absolute inset-0 pointer-events-none"
            >
              {renderConnector(colX[0], 170, 250)}
              {renderConnector(colX[1], 130, 210)}
              {renderConnector(colX[0], 370, 450)}
              {renderConnector(colX[1], 330, 410)}
              {renderConnector(colX[2], 170, 370)}

              {renderConnector(colX[0], 610, 690)}
              {renderConnector(colX[1], 570, 650)}
              {renderConnector(colX[0], 810, 890)}
              {renderConnector(colX[1], 770, 850)}
              {renderConnector(colX[2], 610, 810)}

              {renderConnector(colX[3], 270, 710)}
            </svg>

            {['FIRST ROUND', 'QUARTERFINALS', 'SEMIFINALS', 'CHAMPIONSHIP'].map((title, idx) => (
              <div
                key={idx}
                style={{ left: `${colX[idx]}px`, top: '16px', width: `${slotW}px`, height: '32px' }}
                className="absolute flex items-center justify-center rounded-full bg-white border-2 border-amber-500 text-slate-900 font-black text-[11px] tracking-wide shadow-xs"
              >
                {title}
              </div>
            ))}

            {/* Top Half */}
            <OverlapSlot x={colX[0]} y={170} fixedTeam={s8} game={r1g1} />
            <OverlapSlot x={colX[0]} y={250} fixedTeam={s9} game={r1g1} />

            <OverlapSlot x={colX[1]} y={130} fixedTeam={s1} label="BYE" game={r2g1} />
            <OverlapSlot x={colX[1]} y={210} team1={w1_r1g1} team2={w2_r1g1} game={r2g1} />

            <OverlapSlot x={colX[0]} y={370} fixedTeam={s5} game={r1g2} />
            <OverlapSlot x={colX[0]} y={450} fixedTeam={s12} game={r1g2} />

            <OverlapSlot x={colX[1]} y={330} fixedTeam={s4} label="BYE" game={r2g2} />
            <OverlapSlot x={colX[1]} y={410} team1={w1_r1g2} team2={w2_r1g2} game={r2g2} />

            {/* Semifinal 1 */}
            <OverlapSlot x={colX[2]} y={170} team1={w1_r2g1} team2={w2_r2g1} game={r3g1} />
            <OverlapSlot x={colX[2]} y={370} team1={w1_r2g2} team2={w2_r2g2} game={r3g1} />

            {/* Bottom Half */}
            <OverlapSlot x={colX[0]} y={610} fixedTeam={s6} game={r1g3} />
            <OverlapSlot x={colX[0]} y={690} fixedTeam={s11} game={r1g3} />

            <OverlapSlot x={colX[1]} y={570} fixedTeam={s3} label="BYE" game={r2g3} />
            <OverlapSlot x={colX[1]} y={650} team1={w1_r1g3} team2={w2_r1g3} game={r2g3} />

            <OverlapSlot x={colX[0]} y={810} fixedTeam={s7} game={r1g4} />
            <OverlapSlot x={colX[0]} y={890} fixedTeam={s10} game={r1g4} />

            <OverlapSlot x={colX[1]} y={770} fixedTeam={s2} label="BYE" game={r2g4} />
            <OverlapSlot x={colX[1]} y={850} team1={w1_r1g4} team2={w2_r1g4} game={r2g4} />

            {/* Semifinal 2 */}
            <OverlapSlot x={colX[2]} y={610} team1={w1_r2g3} team2={w2_r2g3} game={r3g2} />
            <OverlapSlot x={colX[2]} y={810} team1={w1_r2g4} team2={w2_r2g4} game={r3g2} />

            {/* Championship Matchup Comparison */}
            <OverlapSlot x={colX[3]} y={270} team1={w1_r3g1} team2={w2_r3g1} game={r4g1} />
            <OverlapSlot x={colX[3]} y={710} team1={w1_r3g2} team2={w2_r3g2} game={r4g1} />

            {/* Center Branding */}
            <div
              style={{ left: `${colX[3]}px`, top: '470px', width: `${slotW}px` }}
              className="absolute text-center pointer-events-none"
            >
              <div className="text-[13px] font-black text-slate-900 tracking-wider leading-tight">CFP NATIONAL</div>
              <div className="text-[16px] font-black text-amber-600 tracking-wider leading-tight">CHAMPIONSHIP</div>
            </div>

            {/* National Champion Comparison */}
            <div
              style={{ left: `${champX}px`, top: '428px', width: `${slotW}px` }}
              className="absolute text-center text-[13px] font-black text-slate-900 tracking-wider pointer-events-none"
            >
              🏆 CHAMPION PICK
            </div>
            <OverlapSlot x={champX} y={490} team1={champ1} team2={champ2} game={champGame} />

          </div>
        </div>
      </div>
    </div>
  );
}
