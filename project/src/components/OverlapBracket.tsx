import { useState, useEffect } from 'react';
import { supabase, Game, Team } from '../lib/supabase';
import { Scale, RefreshCw, Printer } from 'lucide-react';

interface OverlapBracketProps {
  entry1: string;
  entry2: string;
  bannerYear: string;
}

export default function OverlapBracket({ entry1, entry2 }: OverlapBracketProps) {
  const [games, setGames] = useState<Game[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [picks1, setPicks1] = useState<Map<string, string>>(new Map());
  const [picks2, setPicks2] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    loadData();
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
      loadedTeams.sort((a, b) => (Number(a.rank) || 0) - (Number(b.rank) || 0));
      setTeams(loadedTeams);

      const p1Map = new Map<string, string>();
      const p2Map = new Map<string, string>();

      (p1Res.data || []).forEach((pick) => p1Map.set(pick.game_id, pick.picked_team_id));
      (p2Res.data || []).forEach((pick) => p2Map.set(pick.game_id, pick.picked_team_id));

      setPicks1(p1Map);
      setPicks2(p2Map);
    } catch (err) {
      console.error('Error loading overlap data:', err);
    }
  };

  const getTeamById = (id: string | undefined): Team | null => teams.find((t) => t.id === id) || null;
  const getTeamByRank = (rankNum: number): Team | null => teams.find((t) => Number(t.rank) === Number(rankNum)) || null;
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
  const slotW = 160;
  const colX = [30, 240, 450, 660, 870];

  const OverlapSlot = ({ x, y, team1, team2, fixedTeam }: { x: number; y: number; team1?: Team | null; team2?: Team | null; fixedTeam?: Team | null; }) => {
    if (fixedTeam) {
      return (
        <g>
          <line x1={x} y1={y} x2={x + slotW} y2={y} stroke="#0f172a" strokeWidth="2.5" strokeLinecap="square" />
          <foreignObject x={x} y={y - 28} width={slotW} height={28}>
            <div className="w-full h-full flex items-center justify-between px-1.5 text-[12.5px] font-bold uppercase tracking-tight select-none text-slate-900">
              <span className="truncate"><span className="font-extrabold text-amber-600 mr-1">#{fixedTeam.rank || fixedTeam.seed}</span><span>{fixedTeam.name}</span></span>
            </div>
          </foreignObject>
        </g>
      );
    }

    const isAgree = team1 && team2 && team1.id === team2.id;
    const t1 = team1 || null;
    const t2 = team2 || null;

    return (
      <g>
        <line x1={x} y1={y} x2={x + slotW} y2={y} stroke="#0f172a" strokeWidth="2.5" strokeLinecap="square" />
        {isAgree && t1 ? (
          <foreignObject x={x} y={y - 28} width={slotW} height={28}>
            <div className="w-full h-full flex items-center justify-between px-1.5 text-[12.5px] font-bold uppercase tracking-tight rounded bg-green-100 text-green-950 select-none border border-green-300">
              <span className="truncate"><span className="font-extrabold mr-1">#{t1.rank || t1.seed}</span><span>{t1.name}</span></span>
              <span className="text-[10px] font-black bg-green-700 text-white px-1.5 py-0.5 rounded-sm flex-shrink-0 ml-1">#1 & #2</span>
            </div>
          </foreignObject>
        ) : (t1 || t2) ? (
          <>
            {t1 && (
              <foreignObject x={x} y={y - 28} width={slotW} height={28}>
                <div className="w-full h-full flex items-center justify-between px-1.5 text-[12.5px] font-bold uppercase tracking-tight rounded bg-blue-50 text-blue-900 select-none border border-blue-200">
                  <span className="truncate"><span className="font-extrabold mr-1">#{t1.rank || t1.seed}</span><span>{t1.name}</span></span>
                  <span className="text-[10px] font-black bg-blue-600 text-white px-1.5 py-0.5 rounded-sm flex-shrink-0 ml-1">#1</span>
                </div>
              </foreignObject>
            )}
            {t2 && (
              <foreignObject x={x} y={y} width={slotW} height={28}>
                <div className="w-full h-full flex items-center justify-between px-1.5 text-[12.5px] font-bold uppercase tracking-tight rounded bg-amber-50 text-amber-950 select-none mt-[2px] border border-amber-200">
                  <span className="truncate"><span className="font-extrabold mr-1">#{t2.rank || t2.seed}</span><span>{t2.name}</span></span>
                  <span className="text-[10px] font-black bg-amber-600 text-white px-1.5 py-0.5 rounded-sm flex-shrink-0 ml-1">#2</span>
                </div>
              </foreignObject>
            )}
          </>
        ) : (
          <foreignObject x={x} y={y - 28} width={slotW} height={28}>
            <div className="w-full h-full flex items-center px-1 text-xs text-gray-400 italic select-none">—</div>
          </foreignObject>
        )}
      </g>
    );
  };

  const renderConnector = (x1: number, y1: number, y2: number, nextX: number) => {
    const startX = x1 + slotW;
    const connectorX = startX + 22;
    const midY = (y1 + y2) / 2;
    const r = 12;
    return (
      <path
        d={`M ${startX} ${y1} H ${connectorX - r} Q ${connectorX} ${y1} ${connectorX} ${y1 + r} V ${midY - r} Q ${connectorX} ${midY} ${connectorX + r} ${midY} H ${nextX} M ${startX} ${y2} H ${connectorX - r} Q ${connectorX} ${y2} ${connectorX} ${y2 - r} V ${midY + r} Q ${connectorX} ${midY} ${connectorX + r} ${midY} H ${nextX}`}
        fill="none" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round"
      />
    );
  };

  return (
    <div id="overlap-bracket" style={{ pageBreakAfter: 'always' }} className="bg-[#0b1b3d] rounded-2xl shadow-2xl p-4 sm:p-7 border-2 border-amber-400 text-slate-100 mt-10 print:bg-white print:text-black print:border-none print:shadow-none print:p-0 print:m-0 print:block print:w-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 mb-6 border-b border-blue-900/80 print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-400 flex-shrink-0"><Scale className="w-6 h-6" /></div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight font-['Barlow_Condensed']">CFP OVERLAP COMPARISON</h2>
              <span className="text-xs font-black bg-amber-500 text-slate-950 px-2.5 py-0.5 rounded-full uppercase">Bracket #1 vs. #2</span>
            </div>
            <p className="text-xs text-blue-200 mt-0.5">Identical picks vs. divergent hedges.</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={handleRefresh} disabled={isRefreshing} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-800/80 hover:bg-blue-700 text-blue-100 border border-blue-600 rounded-lg text-xs font-bold transition-all shadow-sm">
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 rounded-lg text-xs font-bold transition-all shadow-sm">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>

        <div className="bg-[#07132c] border border-blue-900/80 px-4 py-2 rounded-xl text-center flex-shrink-0">
          <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider font-['Barlow_Condensed']">Agreement Rate</div>
          <div className="text-xl font-black text-white">{agreementPct}% Match</div>
          <div className="text-[10px] text-blue-300">{matchingCount} of {totalCompared} picks identical</div>
        </div>
      </div>

      <div className="w-full bg-white rounded-xl p-3 sm:p-5 overflow-x-auto shadow-inner border border-gray-300 text-slate-900 print:border-none print:shadow-none print:p-0 print:m-0 print:w-full print:h-[90vh] print:flex print:items-center print:justify-center print:overflow-hidden">
        <div className="w-full min-w-[800px] print:min-w-0 print:h-full print:w-full print:flex print:justify-center">
          <svg className="w-full h-auto block print:max-h-[90vh] print:max-w-full" viewBox="0 0 1240 1000" preserveAspectRatio="xMidYMid meet">
            {['FIRST ROUND', 'QUARTERFINALS', 'SEMIFINALS', 'CHAMPIONSHIP'].map((title, idx) => (
              <g key={idx} transform="translate(0, 20)">
                <rect x={colX[idx]} y={10} width={160} height={32} rx={16} fill="#ffffff" stroke="#f59e0b" strokeWidth="2" />
                <text x={colX[idx] + 80} y={27} textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="900" letterSpacing="0.3" alignmentBaseline="middle">{title}</text>
              </g>
            ))}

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

            <OverlapSlot x={colX[2]} y={550} team1={w1_r2g3} team2={w2_r2g3} />
            <OverlapSlot x={colX[2]} y={750} team1={w1_r2g4} team2={w2_r2g4} />
            {renderConnector(colX[2], 550, 750, colX[3])}

            {/* Championship */}
            <OverlapSlot x={colX[3]} y={210} team1={w1_r3g1} team2={w2_r3g1} />
            <OverlapSlot x={colX[3]} y={650} team1={w1_r3g2} team2={w2_r3g2} />
            {renderConnector(colX[3], 210, 650, 1070)}

            <line x1={1070} y1={430} x2={1220} y2={430} stroke="#f59e0b" strokeWidth="2.5" />
            <OverlapSlot x={1070} y={430} team1={champ1} team2={champ2} />
          </svg>
        </div>
      </div>
    </div>
  );
}
