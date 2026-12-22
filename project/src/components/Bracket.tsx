import { useState, useEffect } from 'react';
import { supabase, Game, Team } from '../lib/supabase';
import { Check, X, Lock, CheckCircle, Info, Printer } from 'lucide-react';

interface BracketProps {
  isLocked: boolean;
  isAdmin?: boolean;
  userName: string;
  bannerYear: string;
  entryNumber?: number;
  totalEntries?: number;
  primaryUserName?: string;
}

interface EspnTeamMeta {
  id: string;
  color: string;
  defaultLogo: string;
  darkLogo: string;
}

type PickStatus = 'won' | 'lost' | 'alive' | 'none';

const normalizeName = (s: string) =>
  s ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').trim().toLowerCase() : '';

const TEAM_ALIASES: Record<string, string[]> = {
  'miami (fl)otipo': ['miami', 'miami (fl)'],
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
      const rawDefault = logos[0]?.href || `https://a.espncdn.com/i/teamlogos/ncaa/500/${t.id}.png`;
      const rawDark = rawDefault;
      const defaultLogo = String(rawDefault).replace(/^http:\/\//i, 'https://');
      const darkLogo = String(rawDark).replace(/^http:\/\//i, 'https://');
      const color = t.color ? `#${String(t.color).replace('#', '')}` : '#1e293b';

      const meta: EspnTeamMeta = { id: String(t.id), color, defaultLogo, darkLogo };
      const keys = [t.location, t.shortDisplayName, t.displayName].filter(Boolean).map((k: string) => normalizeName(k));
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
  if (!teamName) return null;
  const norm = normalizeName(teamName);
  const overrideColor = TEAM_COLOR_OVERRIDES[norm];
  let base: EspnTeamMeta | null = dir[norm] || null;
  if (!base) {
    const aliases = TEAM_ALIASES[norm];
    if (aliases) {
      for (const alias of aliases) {
        if (dir[alias]) { base = dir[alias]; break; }
      }
    }
  }
  if (!base) return null;
  return overrideColor ? { ...base, color: overrideColor } : base;
}

function getPickStatus(game: Game | undefined, teamId: string | undefined, eliminatedTeamIds: Set<string>): PickStatus {
  if (!game || !teamId) return 'none';
  if (game.winner_id) return game.winner_id === teamId ? 'won' : 'lost';
  if (eliminatedTeamIds.has(teamId)) return 'lost';
  return 'alive';
}

export default function Bracket({
  isLocked,
  isAdmin = false,
  userName,
  bannerYear,
  entryNumber = 1,
  totalEntries = 1,
}: BracketProps) {
  const [games, setGames] = useState<Game[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [picks, setPicks] = useState<Map<string, string>>(new Map());
  const [espnDir, setEspnDir] = useState<Record<string, EspnTeamMeta>>({});
  const [loading, setLoading] = useState(true);
  const [tiebreaker, setTiebreaker] = useState<number | ''>('');
  const [bracketSubmitted, setBracketSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    loadBracketData();
    fetchEspnTeamDirectory().then(setEspnDir);
  }, [userName, isLocked]);

  const loadBracketData = async () => {
    setLoading(true);
    try {
      const cleanName = userName ? userName.trim() : '';
      if (!cleanName) return;

      const [gamesRes, teamsRes, userRes] = await Promise.all([
        supabase.from('games').select('*').order('round').order('game_number'),
        supabase.from('teams').select('*'),
        supabase.from('users').select('tiebreaker_score, bracket_submitted').eq('display_name', cleanName).maybeSingle(),
      ]);

      setGames(gamesRes.data || []);
      setTeams(teamsRes.data || []);

      const { data: picksData } = await supabase.from('picks').select('*').eq('user_name', cleanName);
      const picksMap = new Map<string, string>();
      (picksData || []).forEach((pick) => {
        if (pick?.game_id && pick?.picked_team_id) {
          picksMap.set(pick.game_id, pick.picked_team_id);
        }
      });
      setPicks(picksMap);

      if (userRes.data) {
        setTiebreaker(userRes.data.tiebreaker_score ?? '');
        setBracketSubmitted(userRes.data.bracket_submitted ?? false);
      }
    } catch (error) {
      console.error('Error loading bracket data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getTeamById = (id: string | null) => teams.find((t) => t.id === id) || null;
  const getTeamByRank = (rankNum: number) => teams.find((t) => Number(t.rank || t.seed) === Number(rankNum)) || null;
  const getPickedTeamForGame = (gameId: string | undefined) => (gameId ? getTeamById(picks.get(gameId) || null) : null);
  const getGameByRoundAndNumber = (round: number, gameNumber: number) => games.find((g) => g.round === round && g.game_number === gameNumber);

  const handleTeamSelection = async (gameId: string | undefined, teamId: string | undefined) => {
    if (!gameId || !teamId || ((isLocked && !isAdmin) || bracketSubmitted)) return;

    const newPicks = new Map(picks);
    newPicks.set(gameId, teamId);
    setPicks(newPicks);

    try {
      const cleanName = userName.trim();
      const { data: existingPick } = await supabase
        .from('picks')
        .select('id')
        .eq('game_id', gameId)
        .eq('user_name', cleanName)
        .maybeSingle();

      if (existingPick?.id) {
        await supabase.from('picks').update({ picked_team_id: teamId, updated_at: new Date().toISOString() }).eq('id', existingPick.id);
      } else {
        await supabase.from('picks').insert({ user_name: cleanName, game_id: gameId, picked_team_id: teamId });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleTiebreakerChange = async (value: number | '') => {
    setTiebreaker(value);
    if ((isLocked && !isAdmin) || value === '') return;
    try {
      await supabase.from('users').update({ tiebreaker_score: value }).eq('display_name', userName.trim());
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmitBracket = async () => {
    if ((isLocked && !isAdmin) || bracketSubmitted) return;
    if (picks.size < 11 || tiebreaker === '') {
      setSubmitMessage({ type: 'error', text: 'Please complete all 11 picks and enter a tiebreaker score.' });
      return;
    }
    setSubmitting(true);
    try {
      await supabase.from('users').update({ bracket_submitted: true, tiebreaker_score: tiebreaker }).eq('display_name', userName.trim());
      setBracketSubmitted(true);
      setSubmitMessage({ type: 'success', text: `Bracket #${entryNumber} submitted successfully!` });
    } catch (err) {
      setSubmitMessage({ type: 'error', text: 'Error submitting bracket.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnsubmitBracket = async () => {
    if ((isLocked && !isAdmin) || !bracketSubmitted) return;
    setBracketSubmitted(false);
    try {
      await supabase.from('users').update({ bracket_submitted: false }).eq('display_name', userName.trim());
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-white font-bold">Loading bracket...</div>;
  }

  const eliminatedTeamIds = new Set<string>();
  games.forEach((g) => {
    if (g.winner_id) {
      if (g.team1_id && g.team1_id !== g.winner_id) eliminatedTeamIds.add(g.team1_id);
      if (g.team2_id && g.team2_id !== g.winner_id) eliminatedTeamIds.add(g.team2_id);
    }
  });

  const r1g1 = getGameByRoundAndNumber(1, 1);
  const r1g2 = getGameByRoundAndNumber(1, 2);
  const r1g3 = getGameByRoundAndNumber(1, 3);
  const r1g4 = getGameByRoundAndNumber(1, 4);

  const r2g1 = getGameByRoundAndNumber(2, 1);
  const r2g2 = getGameByRoundAndNumber(2, 2);
  const r2g3 = getGameByRoundAndNumber(2, 3);
  const r2g4 = getGameByRoundAndNumber(2, 4);

  const r3g1 = getGameByRoundAndNumber(3, 1);
  const r3g2 = getGameByRoundAndNumber(3, 2);
  const r4g1 = getGameByRoundAndNumber(4, 1);

  const s1 = getTeamByRank(1);  const s2 = getTeamByRank(2);
  const s3 = getTeamByRank(3);  const s4 = getTeamByRank(4);
  const s5 = getTeamByRank(5);  const s6 = getTeamByRank(6);
  const s7 = getTeamByRank(7);  const s8 = getTeamByRank(8);
  const s9 = getTeamByRank(9);  const s10 = getTeamByRank(10);
  const s11 = getTeamByRank(11); const s12 = getTeamByRank(12);

  const winnerR1G1 = getPickedTeamForGame(r1g1?.id);
  const winnerR1G2 = getPickedTeamForGame(r1g2?.id);
  const winnerR1G3 = getPickedTeamForGame(r1g3?.id);
  const winnerR1G4 = getPickedTeamForGame(r1g4?.id);

  const winnerR2G1 = getPickedTeamForGame(r2g1?.id);
  const winnerR2G2 = getPickedTeamForGame(r2g2?.id);
  const winnerR2G3 = getPickedTeamForGame(r2g3?.id);
  const winnerR2G4 = getPickedTeamForGame(r2g4?.id);

  const winnerR3G1 = getPickedTeamForGame(r3g1?.id);
  const winnerR3G2 = getPickedTeamForGame(r3g2?.id);
  const champion = getPickedTeamForGame(r4g1?.id);

  const TeamCard = ({ team, gameId, isSelected, label }: { team: Team | null; gameId?: string; isSelected?: boolean; label?: string; }) => {
    const isClickDisabled = (isLocked && !isAdmin) || bracketSubmitted || !gameId;
    const meta = team ? getTeamMeta(team.name, espnDir) : null;
    const game = games.find((g) => g.id === gameId);
    const status: PickStatus = team ? getPickStatus(game, team.id, eliminatedTeamIds) : 'none';

    const isUserPick = Boolean(isSelected);
    const isWon = isUserPick && status === 'won';
    const isLost = isUserPick && status === 'lost';
    const isOpponentLost = !isUserPick && status === 'lost';

    let cardBorder = 'border-slate-700 hover:border-amber-400';
    let cardBg = 'bg-slate-900';
    let textStyle = 'text-white';
    let opacity = '';

    if (isWon) {
      cardBorder = 'border-emerald-500 ring-1 ring-emerald-500/50';
      textStyle = 'text-emerald-300';
      cardBg = 'bg-slate-950';
    } else if (isLost) {
      cardBorder = 'border-red-500/90 ring-1 ring-red-500/40';
      textStyle = 'line-through decoration-red-500 decoration-2 text-red-300';
      cardBg = 'bg-slate-950';
      opacity = 'opacity-80';
    } else if (isUserPick) {
      cardBorder = 'border-amber-400';
      textStyle = 'text-amber-300';
      cardBg = 'bg-slate-950';
    } else if (isOpponentLost) {
      opacity = 'opacity-40';
      textStyle = 'line-through text-slate-500';
    }

    return (
      <div className={`flex flex-col ${opacity} my-1`}>
        {label && <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider mb-0.5">{label}</span>}
        {team ? (
          <button
            type="button"
            onClick={() => gameId && handleTeamSelection(gameId, team.id)}
            disabled={isClickDisabled}
            className={`w-full h-10 flex items-stretch overflow-hidden rounded border-2 transition-colors select-none ${cardBorder} ${isClickDisabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <span className={`w-8 flex-shrink-0 font-black text-xs flex items-center justify-center ${isLost ? 'bg-red-900 text-red-200' : isWon ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'}`}>
              {team.rank || team.seed}
            </span>
            <span className="w-9 flex-shrink-0 flex items-center justify-center p-1" style={{ backgroundColor: meta?.color || '#334155' }}>
              {meta ? (
                <img src={meta.darkLogo} alt={team.name} className={`w-full h-full object-contain drop-shadow-sm ${isLost ? 'grayscale' : ''}`} />
              ) : (
                <span className="text-[10px] font-black text-white">{team.name.slice(0, 2).toUpperCase()}</span>
              )}
            </span>
            <span className={`flex-1 flex items-center justify-between px-2.5 text-xs font-black uppercase tracking-tight truncate ${cardBg} ${textStyle}`}>
              <span className="truncate">{team.name}</span>
              {isWon && <Check className="w-3.5 h-3.5 text-emerald-400 ml-1 flex-shrink-0" />}
              {isLost && <X className="w-3.5 h-3.5 text-red-400 ml-1 flex-shrink-0" />}
              {isUserPick && !isWon && !isLost && <Check className="w-3.5 h-3.5 text-amber-400 ml-1 flex-shrink-0" />}
            </span>
          </button>
        ) : (
          <div className="w-full h-10 flex items-center px-3 rounded bg-slate-100 border-2 border-slate-300 text-xs text-slate-400 font-semibold italic select-none">
            TBD
          </div>
        )}
      </div>
    );
  };

  const champMeta = champion ? getTeamMeta(champion.name, espnDir) : null;
  const champStatus: PickStatus = champion ? getPickStatus(r4g1, champion.id, eliminatedTeamIds) : 'none';
  const isChampWon = champStatus === 'won';
  const isChampLost = champStatus === 'lost';

  return (
    <div className="bg-[#0b1b3d] rounded-2xl shadow-xl p-4 sm:p-6 border border-blue-900/60 mb-8 text-slate-100">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-blue-900/80">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-400 font-black text-lg">
            #{entryNumber}
          </div>
          <div>
            <h2 className="text-xl font-black text-white uppercase tracking-tight flex items-center gap-2">
              <span>{userName}</span>
              {totalEntries > 1 && (
                <span className="text-xs font-bold text-amber-400 bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-500/30">
                  Entry {entryNumber} of {totalEntries}
                </span>
              )}
            </h2>
            <p className="text-xs text-blue-200">Click any team card below to advance them</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={() => window.print()} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <div>
            {bracketSubmitted ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-green-950/60 text-green-300 border border-green-800">
                <CheckCircle className="w-3.5 h-3.5" /> Submitted
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-amber-950/60 text-amber-300 border border-amber-800">
                In Progress
              </span>
            )}
          </div>
        </div>
      </div>

      {submitMessage && (
        <div className={`mb-4 rounded-lg p-3 text-center text-sm font-semibold border ${submitMessage.type === 'success' ? 'bg-green-950/80 border-green-700 text-green-200' : 'bg-red-950/80 border-red-700 text-red-200'}`}>
          {submitMessage.text}
        </div>
      )}

      {/* Grid */}
      <div className="w-full bg-slate-50 rounded-xl p-4 shadow-inner border border-gray-300 text-slate-900 mb-6 overflow-x-auto">
        <div className="min-w-[1024px] grid grid-cols-4 gap-6">

          {/* Round 1 */}
          <div className="flex flex-col space-y-4">
            <div className="text-center font-black text-xs uppercase bg-white border-2 border-amber-500 py-2 rounded-full text-slate-900">First Round (Campus)</div>
            <div className="bg-white/70 p-3 rounded-xl border space-y-2">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase">Matchup 1 (#8 vs #9)</span>
              <TeamCard team={s8} gameId={r1g1?.id} isSelected={winnerR1G1?.rank === 8 || winnerR1G1?.seed === 8} />
              <TeamCard team={s9} gameId={r1g1?.id} isSelected={winnerR1G1?.rank === 9 || winnerR1G1?.seed === 9} />
            </div>
            <div className="bg-white/70 p-3 rounded-xl border space-y-2">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase">Matchup 2 (#5 vs #12)</span>
              <TeamCard team={s5} gameId={r1g2?.id} isSelected={winnerR1G2?.rank === 5 || winnerR1G2?.seed === 5} />
              <TeamCard team={s12} gameId={r1g2?.id} isSelected={winnerR1G2?.rank === 12 || winnerR1G2?.seed === 12} />
            </div>
            <div className="bg-white/70 p-3 rounded-xl border space-y-2">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase">Matchup 3 (#6 vs #11)</span>
              <TeamCard team={s6} gameId={r1g3?.id} isSelected={winnerR1G3?.rank === 6 || winnerR1G3?.seed === 6} />
              <TeamCard team={s11} gameId={r1g3?.id} isSelected={winnerR1G3?.rank === 11 || winnerR1G3?.seed === 11} />
            </div>
            <div className="bg-white/70 p-3 rounded-xl border space-y-2">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase">Matchup 4 (#7 vs #10)</span>
              <TeamCard team={s7} gameId={r1g4?.id} isSelected={winnerR1G4?.rank === 7 || winnerR1G4?.seed === 7} />
              <TeamCard team={s10} gameId={r1g4?.id} isSelected={winnerR1G4?.rank === 10 || winnerR1G4?.seed === 10} />
            </div>
          </div>

          {/* QF */}
          <div className="flex flex-col justify-around space-y-4">
            <div className="text-center font-black text-xs uppercase bg-white border-2 border-amber-500 py-2 rounded-full text-slate-900">Quarterfinals (NY6)</div>
            <div className="bg-white/70 p-3 rounded-xl border space-y-2">
              <span className="text-[10px] font-extrabold text-amber-700 uppercase">#1 Seed Bye</span>
              <TeamCard team={s1} gameId={r2g1?.id} isSelected={winnerR2G1?.rank === 1 || winnerR2G1?.seed === 1} label="BYE" />
              <TeamCard team={winnerR1G1} gameId={r2g1?.id} isSelected={winnerR2G1?.id === winnerR1G1?.id && !!winnerR1G1} label="Winner 8/9" />
            </div>
            <div className="bg-white/70 p-3 rounded-xl border space-y-2">
              <span className="text-[10px] font-extrabold text-amber-700 uppercase">#4 Seed Bye</span>
              <TeamCard team={s4} gameId={r2g2?.id} isSelected={winnerR2G2?.rank === 4 || winnerR2G2?.seed === 4} label="BYE" />
              <TeamCard team={winnerR1G2} gameId={r2g2?.id} isSelected={winnerR2G2?.id === winnerR1G2?.id && !!winnerR1G2} label="Winner 5/12" />
            </div>
            <div className="bg-white/70 p-3 rounded-xl border space-y-2">
              <span className="text-[10px] font-extrabold text-amber-700 uppercase">#3 Seed Bye</span>
              <TeamCard team={s3} gameId={r2g3?.id} isSelected={winnerR2G3?.rank === 3 || winnerR2G3?.seed === 3} label="BYE" />
              <TeamCard team={winnerR1G3} gameId={r2g3?.id} isSelected={winnerR2G3?.id === winnerR1G3?.id && !!winnerR1G3} label="Winner 6/11" />
            </div>
            <div className="bg-white/70 p-3 rounded-xl border space-y-2">
              <span className="text-[10px] font-extrabold text-amber-700 uppercase">#2 Seed Bye</span>
              <TeamCard team={s2} gameId={r2g4?.id} isSelected={winnerR2G4?.rank === 2 || winnerR2G4?.seed === 2} label="BYE" />
              <TeamCard team={winnerR1G4} gameId={r2g4?.id} isSelected={winnerR2G4?.id === winnerR1G4?.id && !!winnerR1G4} label="Winner 7/10" />
            </div>
          </div>

          {/* SF */}
          <div className="flex flex-col justify-around space-y-8">
            <div className="text-center font-black text-xs uppercase bg-white border-2 border-amber-500 py-2 rounded-full text-slate-900">Semifinals</div>
            <div className="bg-white/70 p-4 rounded-xl border space-y-3">
              <span className="text-[10px] font-extrabold text-amber-700 uppercase">Semifinal 1</span>
              <TeamCard team={winnerR2G1} gameId={r3g1?.id} isSelected={winnerR3G1?.id === winnerR2G1?.id && !!winnerR2G1} label="QF 1 Winner" />
              <TeamCard team={winnerR2G2} gameId={r3g1?.id} isSelected={winnerR3G1?.id === winnerR2G2?.id && !!winnerR2G2} label="QF 2 Winner" />
            </div>
            <div className="bg-white/70 p-4 rounded-xl border space-y-3">
              <span className="text-[10px] font-extrabold text-amber-700 uppercase">Semifinal 2</span>
              <TeamCard team={winnerR2G3} gameId={r3g2?.id} isSelected={winnerR3G2?.id === winnerR2G3?.id && !!winnerR3G3} label="QF 3 Winner" />
              <TeamCard team={winnerR2G4} gameId={r3g2?.id} isSelected={winnerR3G2?.id === winnerR2G4?.id && !!winnerR3G4} label="QF 4 Winner" />
            </div>
          </div>

          {/* Champ */}
          <div className="flex flex-col justify-center space-y-6">
            <div className="text-center font-black text-xs uppercase bg-white border-2 border-amber-500 py-2 rounded-full text-slate-900">National Championship</div>
            <div className="bg-white/70 p-4 rounded-xl border space-y-3">
              <span className="text-[10px] font-extrabold text-amber-700 uppercase">Championship Game</span>
              <TeamCard team={winnerR3G1} gameId={r4g1?.id} isSelected={champion?.id === winnerR3G1?.id && !!winnerR3G1} label="Semi 1 Winner" />
              <TeamCard team={winnerR3G2} gameId={r4g1?.id} isSelected={champion?.id === winnerR3G2?.id && !!winnerR3G2} label="Semi 2 Winner" />
            </div>

            <div className="p-4 bg-gradient-to-b from-amber-500/20 to-slate-900 border-2 border-amber-400 rounded-xl text-center shadow-lg">
              <div className="text-xs font-black text-amber-400 uppercase tracking-widest mb-1">
                {isChampLost ? '✕ Champion Eliminated' : isChampWon ? '🏆 National Champion!' : '🏆 National Champion'}
              </div>
              {champion ? (
                <div className={`w-full h-12 flex items-stretch overflow-hidden rounded-lg border-2 shadow-lg ${isChampLost ? 'border-red-500 bg-slate-950' : isChampWon ? 'border-emerald-500 bg-slate-950' : 'border-amber-400 bg-slate-950'}`}>
                  <span className={`w-9 font-black text-sm flex items-center justify-center ${isChampLost ? 'bg-red-900 text-red-200' : isChampWon ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'}`}>
                    {champion.rank || champion.seed}
                  </span>
                  <span className="w-10 flex items-center justify-center p-1" style={{ backgroundColor: champMeta?.color || '#334155' }}>
                    {champMeta ? <img src={champMeta.darkLogo} alt={champion.name} className="w-full h-full object-contain" /> : null}
                  </span>
                  <span className={`flex-1 flex items-center px-3 text-sm font-black uppercase truncate text-amber-300`}>
                    <span className="truncate">{champion.name}</span>
                  </span>
                </div>
              ) : (
                <div className="py-2 text-xs font-bold text-amber-200/70 italic">Pick your champion above</div>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* Tiebreaker Form */}
      <div className="bg-[#07132c] rounded-xl p-4 mb-3 border border-blue-900/60 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex-1 w-full">
          <label className="block text-xs font-extrabold text-amber-300 uppercase tracking-wider mb-1">
            National Championship Game Total Points Tiebreaker:
          </label>
          <input
            type="number"
            value={tiebreaker}
            onChange={(e) => handleTiebreakerChange(e.target.value === '' ? '' : parseInt(e.target.value))}
            disabled={(isLocked && !isAdmin) || bracketSubmitted}
            className="w-full sm:w-64 px-3 py-1.5 border-2 border-blue-900 rounded-lg font-bold text-sm bg-[#0a1b3f] text-white"
            placeholder="e.g. 58"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto justify-end">
          <button
            onClick={handleSubmitBracket}
            disabled={(isLocked && !isAdmin) || bracketSubmitted || submitting}
            className={`px-5 py-2 rounded-lg font-bold text-sm uppercase tracking-wider transition-all shadow ${bracketSubmitted ? 'bg-green-700 text-white opacity-80' : 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-black cursor-pointer'}`}
          >
            {bracketSubmitted ? 'Submitted' : submitting ? 'Submitting...' : 'Submit Bracket'}
          </button>
          <button
            onClick={handleUnsubmitBracket}
            disabled={(!isAdmin && isLocked) || !bracketSubmitted || submitting}
            className={`px-4 py-2 rounded-lg font-bold text-sm uppercase tracking-wider transition-all shadow ${!bracketSubmitted || (!isAdmin && isLocked) ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-slate-700 text-white hover:bg-slate-600 cursor-pointer'}`}
          >
            Change Picks
          </button>
        </div>
      </div>

    </div>
  );
}
