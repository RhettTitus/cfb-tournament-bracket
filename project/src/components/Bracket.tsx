import { useState, useEffect } from 'react';
import { supabase, Game, Team } from '../lib/supabase';
import { Check, X, Lock, CheckCircle, Info, Printer, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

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
  const [zoomScale, setZoomScale] = useState(1);

  useEffect(() => {
    loadBracketData();
    fetchEspnTeamDirectory().then(setEspnDir);
  }, [userName, isLocked]);

  const loadBracketData = async () => {
    setLoading(true);
    try {
      const cleanName = userName.trim();

      const [gamesRes, teamsRes, userRes] = await Promise.all([
        supabase.from('games').select('*').order('round').order('game_number'),
        supabase.from('teams').select('*'),
        supabase.from('users').select('tiebreaker_score, bracket_submitted').eq('display_name', cleanName).maybeSingle(),
      ]);

      if (gamesRes.error) throw gamesRes.error;
      if (teamsRes.error) throw teamsRes.error;

      const uniqueGameMap = new Map<string, Game>();
      (gamesRes.data || []).forEach((g) => {
        const key = `${g.round}-${g.game_number}`;
        if (!uniqueGameMap.has(key)) {
          uniqueGameMap.set(key, g);
        }
      });
      setGames(Array.from(uniqueGameMap.values()));

      const loadedTeams = teamsRes.data || [];
      loadedTeams.sort((a, b) => (Number(a.rank || a.seed) || 0) - (Number(b.rank || b.seed) || 0));
      setTeams(loadedTeams);

      const { data: picksData, error: picksError } = await supabase
        .from('picks')
        .select('*')
        .eq('user_name', cleanName);

      if (picksError) throw picksError;

      const picksMap = new Map<string, string>();
      (picksData || []).forEach((pick) => {
        picksMap.set(pick.game_id, pick.picked_team_id);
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

  const getTeamById = (id: string | null): Team | null => {
    if (!id) return null;
    return teams.find((t) => t.id === id) || null;
  };

  const getTeamByRank = (rankNum: number): Team | null => {
    return teams.find((t) => Number(t.rank || t.seed) === Number(rankNum)) || null;
  };

  const getPickedTeamForGame = (gameId: string | undefined): Team | null => {
    if (!gameId) return null;
    const pickedTeamId = picks.get(gameId);
    return pickedTeamId ? getTeamById(pickedTeamId) : null;
  };

  const getGameByRoundAndNumber = (round: number, gameNumber: number): Game | undefined => {
    return games.find((g) => g.round === round && g.game_number === gameNumber);
  };

  const handleTeamSelection = async (gameId: string | undefined, teamId: string | undefined) => {
    if (!gameId || !teamId) return;

    if (isLocked && !isAdmin) {
      setSubmitMessage({ type: 'error', text: 'Playoff deadline has passed. Brackets are locked.' });
      return;
    }

    if (bracketSubmitted) {
      setSubmitMessage({ type: 'error', text: 'This bracket is submitted. Click "Change Picks" below to unlock it.' });
      return;
    }

    const newPicks = new Map(picks);
    newPicks.set(gameId, teamId);
    setPicks(newPicks);
    setSubmitMessage(null);

    try {
      const cleanName = userName.trim();
      const { data: existingPick } = await supabase
        .from('picks')
        .select('id')
        .eq('game_id', gameId)
        .eq('user_name', cleanName)
        .maybeSingle();

      if (existingPick?.id) {
        await supabase
          .from('picks')
          .update({ picked_team_id: teamId, updated_at: new Date().toISOString() })
          .eq('id', existingPick.id);
      } else {
        await supabase.from('picks').insert({
          user_name: cleanName,
          game_id: gameId,
          picked_team_id: teamId,
        });
      }
    } catch (error) {
      console.error('Error saving pick:', error);
    }
  };

  const handleTiebreakerChange = async (value: number | '') => {
    setTiebreaker(value);
    if ((isLocked && !isAdmin) || value === '') return;

    try {
      const cleanName = userName.trim();
      await supabase.from('users').update({ tiebreaker_score: value }).eq('display_name', cleanName);
    } catch (error) {
      console.error('Error saving tiebreaker:', error);
    }
  };

  const handleSubmitBracket = async () => {
    if (isLocked && !isAdmin) {
      setSubmitMessage({ type: 'error', text: 'Deadline has passed. Cannot submit bracket.' });
      return;
    }

    const totalGames = 11;
    const pickedGames = picks.size;

    if (games.length === 0) {
      setSubmitMessage({ type: 'error', text: 'CFP bracket is not available yet.' });
      return;
    }

    if (pickedGames < totalGames) {
      setSubmitMessage({
        type: 'error',
        text: `Please complete all 11 game picks before submitting (${pickedGames}/11 picked).`,
      });
      return;
    }

    if (tiebreaker === '') {
      setSubmitMessage({ type: 'error', text: 'Please enter a tiebreaker final score before submitting.' });
      return;
    }

    setSubmitting(true);
    setSubmitMessage(null);

    try {
      const cleanName = userName.trim();
      const { error } = await supabase
        .from('users')
        .update({ bracket_submitted: true, tiebreaker_score: tiebreaker })
        .eq('display_name', cleanName);

      if (error) throw error;

      setBracketSubmitted(true);
      setSubmitMessage({ type: 'success', text: `Bracket #${entryNumber} submitted successfully! Your picks are locked in.` });
    } catch (error) {
      console.error('Error submitting bracket:', error);
      setSubmitMessage({ type: 'error', text: 'Error submitting bracket. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnsubmitBracket = async () => {
    if (isLocked && !isAdmin) {
      setSubmitMessage({ type: 'error', text: 'Tournament deadline has passed. Brackets cannot be modified.' });
      return;
    }

    setBracketSubmitted(false);
    setSubmitMessage({ type: 'success', text: `Bracket #${entryNumber} unlocked! You can now make changes.` });

    try {
      const cleanName = userName.trim();
      await supabase
        .from('users')
        .update({ bracket_submitted: false })
        .eq('display_name', cleanName);
    } catch (error) {
      console.error('Error updating submitted status:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-gray-400 font-semibold">Loading CFP bracket...</div>
      </div>
    );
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

  const slotW = 190;
  const slotH = 34;
  const colX = [25, 255, 485, 715];
  const champX = 945;

  const HtmlTeamCard = ({
    x,
    y,
    team,
    gameId,
    isSelected,
    label,
  }: {
    x: number;
    y: number;
    team: Team | null;
    gameId?: string;
    isSelected?: boolean;
    label?: string;
  }) => {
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
      <>
        {label && (
          <div
            style={{ left: `${x}px`, top: `${y - slotH / 2 - 15}px` }}
            className="absolute text-[9px] font-extrabold text-slate-500 tracking-wider uppercase leading-none select-none pointer-events-none"
          >
            {label}
          </div>
        )}
        <div
          style={{ left: `${x}px`, top: `${y - slotH / 2}px`, width: `${slotW}px`, height: `${slotH}px` }}
          className={`absolute ${opacity}`}
        >
          {team ? (
            <button
              type="button"
              onClick={() => gameId && handleTeamSelection(gameId, team.id)}
              disabled={isClickDisabled}
              className={`w-full h-full flex items-stretch overflow-hidden rounded border-2 transition-colors select-none ${cardBorder} ${isClickDisabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            >
              {/* Seed Badge */}
              <span
                className={`w-7 flex-shrink-0 font-black text-xs flex items-center justify-center ${
                  isLost ? 'bg-red-900 text-red-200' : isWon ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'
                }`}
              >
                {team.rank || team.seed}
              </span>

              {/* Team Color & Logo */}
              <span
                className="w-8 flex-shrink-0 flex items-center justify-center p-1"
                style={{ backgroundColor: meta?.color || '#334155' }}
              >
                {meta ? (
                  <img
                    src={meta.darkLogo}
                    alt={team.name}
                    onError={(e) => {
                      if (e.currentTarget.src !== meta.defaultLogo) {
                        e.currentTarget.src = meta.defaultLogo;
                      }
                    }}
                    className={`w-full h-full object-contain drop-shadow-sm ${isLost ? 'grayscale' : ''}`}
                  />
                ) : (
                  <span className="text-[10px] font-black text-white">
                    {team.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </span>

              {/* Name Bar */}
              <span className={`flex-1 flex items-center justify-between px-2 text-[11.5px] font-black uppercase tracking-tight truncate ${cardBg} ${textStyle}`}>
                <span className="truncate">{team.name}</span>
                {isWon && <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 ml-1 print:hidden" />}
                {isLost && <X className="w-3.5 h-3.5 text-red-400 flex-shrink-0 ml-1 print:hidden" />}
                {isUserPick && !isWon && !isLost && (
                  <Check className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 ml-1 print:hidden" />
                )}
              </span>
            </button>
          ) : (
            <div className="w-full h-full flex items-center px-3 rounded bg-slate-100 border-2 border-slate-300 text-xs text-slate-400 font-semibold italic select-none">
              TBD
            </div>
          )}
        </div>
      </>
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

  const champMeta = champion ? getTeamMeta(champion.name, espnDir) : null;
  const champStatus: PickStatus = champion ? getPickStatus(champGame, champion.id, eliminatedTeamIds) : 'none';
  const isChampWon = champStatus === 'won';
  const isChampLost = champStatus === 'lost';

  return (
    <div
      id={`bracket-${userName.replace(/\s+/g, '-')}`}
      className={`bg-[#0b1b3d] rounded-2xl shadow-xl p-4 sm:p-6 border border-blue-900/60 mb-8 text-slate-100 print:bg-white print:text-black print:border-none print:shadow-none print:p-0 print:m-0 print:block print:break-inside-avoid ${
        totalEntries > 1 ? 'print:break-after-page' : ''
      }`}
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
          .cfp-print-canvas {
            zoom: 0.74 !important;
            margin: 0 auto !important;
          }
        `}
      </style>

      {/* Screen Title & Entry Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-blue-900/80 print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-400 font-black text-lg">
            #{entryNumber}
          </div>
          <div>
            <h2 className="text-xl font-black text-white uppercase tracking-tight flex items-center gap-2">
              <span>{userName}</span>
              {totalEntries && totalEntries > 1 && (
                <span className="text-xs font-bold text-amber-400 bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-500/30">
                  Entry {entryNumber} of {totalEntries}
                </span>
              )}
            </h2>
            <p className="text-xs text-blue-200">
              {bracketSubmitted ? 'Bracket picks locked in. Click "Change Picks" below to modify.' : 'Click any team card on the tree below to advance them'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>

          <div>
            {isLocked && !isAdmin ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-red-950/60 text-red-300 border border-red-800">
                <Lock className="w-3.5 h-3.5" /> Brackets Locked
              </span>
            ) : bracketSubmitted ? (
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

      <div className="hidden print:block text-center text-base font-black uppercase tracking-wide text-slate-900 mb-1">
        {userName} — {bannerYear} College Football Playoff Bracket {totalEntries > 1 ? `(Entry ${entryNumber} of ${totalEntries})` : ''}
      </div>

      {submitMessage && (
        <div
          className={`mb-4 rounded-lg p-3 text-center text-sm font-semibold border print:hidden ${
            submitMessage.type === 'success' ? 'bg-green-950/80 border-green-700 text-green-200' : 'bg-red-950/80 border-red-700 text-red-200'
          }`}
        >
          {submitMessage.text}
        </div>
      )}

      {/* Helpful Mobile Zoom & Swipe Controls */}
      <div className="flex items-center justify-between bg-amber-950/60 border border-amber-500/30 rounded-lg py-1.5 px-3 mb-2 print:hidden">
        <span className="text-[11px] font-bold text-amber-300">
          🔍 Zoom / Swipe to view bracket:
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

      {/* Pure HTML + SVG Overlay Canvas (Zero white-screening!) */}
      <div className="w-full bg-slate-50 rounded-xl p-2 sm:p-4 shadow-inner border border-gray-300 text-slate-900 mb-6 print:bg-white print:border-none print:shadow-none print:p-0 print:m-0">
        <div className="w-full overflow-x-auto touch-pan-x pb-2 print:overflow-visible">
          <div
            style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top left', transition: 'transform 0.15s ease-out' }}
            className="cfp-print-canvas relative w-[1160px] h-[930px] mx-auto select-none"
          >

            {/* Pure SVG Connector Lines Layer */}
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

            {/* Column Header Pills */}
            {['FIRST ROUND (CAMPUS)', 'QUARTERFINALS', 'SEMIFINALS', 'CHAMPIONSHIP'].map((title, idx) => (
              <div
                key={idx}
                style={{ left: `${colX[idx]}px`, top: '16px', width: `${slotW}px`, height: '32px' }}
                className="absolute flex items-center justify-center rounded-full bg-white border-2 border-amber-500 text-slate-900 font-black text-[11px] tracking-wide shadow-xs"
              >
                {title}
              </div>
            ))}

            {/* TOP HALF: Matchup 1 (#8 vs #9 -> Winner plays #1) */}
            <HtmlTeamCard x={colX[0]} y={170} team={s8} gameId={r1g1?.id} isSelected={winnerR1G1?.rank === 8 || winnerR1G1?.seed === 8} />
            <HtmlTeamCard x={colX[0]} y={250} team={s9} gameId={r1g1?.id} isSelected={winnerR1G1?.rank === 9 || winnerR1G1?.seed === 9} />

            <HtmlTeamCard x={colX[1]} y={130} team={s1} gameId={r2g1?.id} isSelected={winnerR2G1?.rank === 1 || winnerR2G1?.seed === 1} label="BYE" />
            <HtmlTeamCard x={colX[1]} y={210} team={winnerR1G1} gameId={r2g1?.id} isSelected={winnerR2G1?.id === winnerR1G1?.id && !!winnerR1G1} />

            {/* TOP HALF: Matchup 2 (#5 vs #12 -> Winner plays #4) */}
            <HtmlTeamCard x={colX[0]} y={370} team={s5} gameId={r1g2?.id} isSelected={winnerR1G2?.rank === 5 || winnerR1G2?.seed === 5} />
            <HtmlTeamCard x={colX[0]} y={450} team={s12} gameId={r1g2?.id} isSelected={winnerR1G2?.rank === 12 || winnerR1G2?.seed === 12} />

            <HtmlTeamCard x={colX[1]} y={330} team={s4} gameId={r2g2?.id} isSelected={winnerR2G2?.rank === 4 || winnerR2G2?.seed === 4} label="BYE" />
            <HtmlTeamCard x={colX[1]} y={410} team={winnerR1G2} gameId={r2g2?.id} isSelected={winnerR2G2?.id === winnerR1G2?.id && !!winnerR1G2} />

            {/* SEMIFINAL 1 */}
            <HtmlTeamCard x={colX[2]} y={170} team={winnerR2G1} gameId={r3g1?.id} isSelected={winnerR3G1?.id === winnerR2G1?.id && !!winnerR2G1} />
            <HtmlTeamCard x={colX[2]} y={370} team={winnerR2G2} gameId={r3g1?.id} isSelected={winnerR3G1?.id === winnerR2G2?.id && !!winnerR3G2} />

            {/* BOTTOM HALF: Matchup 3 (#6 vs #11 -> Winner plays #3) */}
            <HtmlTeamCard x={colX[0]} y={610} team={s6} gameId={r1g3?.id} isSelected={winnerR1G3?.rank === 6 || winnerR1G3?.seed === 6} />
            <HtmlTeamCard x={colX[0]} y={690} team={s11} gameId={r1g3?.id} isSelected={winnerR1G3?.rank === 11 || winnerR1G3?.seed === 11} />

            <HtmlTeamCard x={colX[1]} y={570} team={s3} gameId={r2g3?.id} isSelected={winnerR2G3?.rank === 3 || winnerR2G3?.seed === 3} label="BYE" />
            <HtmlTeamCard x={colX[1]} y={650} team={winnerR1G3} gameId={r2g3?.id} isSelected={winnerR2G3?.id === winnerR1G3?.id && !!winnerR1G3} />

            {/* BOTTOM HALF: Matchup 4 (#7 vs #10 -> Winner plays #2) */}
            <HtmlTeamCard x={colX[0]} y={810} team={s7} gameId={r1g4?.id} isSelected={winnerR1G4?.rank === 7 || winnerR1G4?.seed === 7} />
            <HtmlTeamCard x={colX[0]} y={890} team={s10} gameId={r1g4?.id} isSelected={winnerR1G4?.rank === 10 || winnerR1G4?.seed === 10} />

            <HtmlTeamCard x={colX[1]} y={770} team={s2} gameId={r2g4?.id} isSelected={winnerR2G4?.rank === 2 || winnerR2G4?.seed === 2} label="BYE" />
            <HtmlTeamCard x={colX[1]} y={850} team={winnerR1G4} gameId={r2g4?.id} isSelected={winnerR2G4?.id === winnerR1G4?.id && !!winnerR1G4} />

            {/* SEMIFINAL 2 */}
            <HtmlTeamCard x={colX[2]} y={610} team={winnerR2G3} gameId={r3g2?.id} isSelected={winnerR3G2?.id === winnerR2G3?.id && !!winnerR3G2} />
            <HtmlTeamCard x={colX[2]} y={810} team={winnerR2G4} gameId={r3g2?.id} isSelected={winnerR3G2?.id === winnerR2G4?.id && !!winnerR2G4} />

            {/* NATIONAL CHAMPIONSHIP GAME */}
            <HtmlTeamCard x={colX[3]} y={270} team={winnerR3G1} gameId={r4g1?.id} isSelected={champion?.id === winnerR3G1?.id && !!winnerR3G1} />
            <HtmlTeamCard x={colX[3]} y={710} team={winnerR3G2} gameId={r4g1?.id} isSelected={champion?.id === winnerR3G2?.id && !!winnerR3G2} />

            {/* CENTER BRANDING */}
            <div
              style={{ left: `${colX[3]}px`, top: '470px', width: `${slotW}px` }}
              className="absolute text-center pointer-events-none"
            >
              <div className="text-[13px] font-black text-slate-900 tracking-wider leading-tight">COLLEGE FOOTBALL</div>
              <div className="text-[16px] font-black text-amber-600 tracking-wider leading-tight">PLAYOFF FINAL</div>
            </div>

            {/* NATIONAL CHAMPION PODIUM */}
            <div
              style={{ left: `${champX}px`, top: '446px', width: `${slotW}px` }}
              className={`absolute text-center text-[13px] font-black tracking-wider pointer-events-none ${
                isChampLost ? 'text-red-500' : isChampWon ? 'text-emerald-500' : 'text-amber-600'
              }`}
            >
              {isChampLost ? '✕ CHAMPION ELIMINATED' : isChampWon ? '🏆 NATIONAL CHAMPION!' : '🏆 NATIONAL CHAMPION'}
            </div>
            <div
              style={{ left: `${champX}px`, top: '468px', width: `${slotW}px`, height: '44px' }}
              className={`absolute ${isChampLost ? 'opacity-80' : ''}`}
            >
              {champion ? (
                <div
                  className={`w-full h-full flex items-stretch overflow-hidden rounded-lg border-2 shadow-lg ${
                    isChampLost
                      ? 'border-red-500 ring-1 ring-red-500/50 bg-slate-950'
                      : isChampWon
                      ? 'border-emerald-500 ring-2 ring-emerald-500/60 bg-slate-950'
                      : 'border-amber-400 bg-slate-950'
                  }`}
                >
                  <span
                    className={`w-8 flex-shrink-0 font-black text-sm flex items-center justify-center ${
                      isChampLost ? 'bg-red-900 text-red-200' : isChampWon ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {champion.rank || champion.seed}
                  </span>
                  <span
                    className="w-10 flex-shrink-0 flex items-center justify-center p-1"
                    style={{ backgroundColor: champMeta?.color || '#334155' }}
                  >
                    {champMeta ? (
                      <img
                        src={champMeta.darkLogo}
                        alt={champion.name}
                        onError={(e) => {
                          if (e.currentTarget.src !== champMeta.defaultLogo) {
                            e.currentTarget.src = champMeta.defaultLogo;
                          }
                        }}
                        className={`w-full h-full object-contain ${isChampLost ? 'grayscale' : ''}`}
                      />
                    ) : (
                      <span className="text-xs font-black text-white">
                        {champion.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </span>
                  <span
                    className={`flex-1 flex items-center px-2.5 text-xs font-black uppercase tracking-tight truncate ${
                      isChampLost
                        ? 'line-through decoration-red-500 decoration-2 text-red-300'
                        : isChampWon
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                    }`}
                  >
                    <span className="truncate">{champion.name}</span>
                    {isChampWon && <Check className="w-4 h-4 text-emerald-400 ml-auto flex-shrink-0" />}
                    {isChampLost && <X className="w-4 h-4 text-red-400 ml-auto flex-shrink-0" />}
                  </span>
                </div>
              ) : (
                <div className="w-full h-full flex items-center justify-center rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 text-xs font-bold text-amber-700 italic select-none">
                  Pick Champion
                </div>
              )}
            </div>

          </div>
        </div>
      </div>

      {/* Tiebreaker Form */}
      <div className="bg-[#07132c] rounded-xl p-4 mb-3 border border-blue-900/60 flex flex-col md:flex-row items-center justify-between gap-4 print:hidden">
        <div className="flex-1 w-full">
          <label className="block text-xs font-extrabold text-amber-300 uppercase tracking-wider mb-1 font-['Barlow_Condensed']">
            National Championship Game Total Points Tiebreaker:
          </label>
          <input
            type="number"
            value={tiebreaker}
            onChange={(e) => handleTiebreakerChange(e.target.value === '' ? '' : parseInt(e.target.value))}
            disabled={(isLocked && !isAdmin) || bracketSubmitted}
            className="w-full sm:w-64 px-3 py-1.5 border-2 border-blue-900 rounded-lg focus:ring-2 focus:ring-amber-500 disabled:opacity-50 font-bold text-sm bg-[#0a1b3f] text-white"
            placeholder="e.g. 58"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto justify-end">
          <button
            onClick={handleSubmitBracket}
            disabled={(isLocked && !isAdmin) || bracketSubmitted || submitting}
            className={`px-5 py-2 rounded-lg font-bold text-sm uppercase tracking-wider transition-all whitespace-nowrap shadow font-['Barlow_Condensed'] ${
              bracketSubmitted ? 'bg-green-700 text-white cursor-default opacity-80' : 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-black disabled:opacity-50 disabled:cursor-not-allowed'
            }`}
          >
            {bracketSubmitted ? 'Submitted' : submitting ? 'Submitting...' : 'Submit Bracket'}
          </button>
          <button
            onClick={handleUnsubmitBracket}
            disabled={(!isAdmin && isLocked) || !bracketSubmitted || submitting}
            className={`px-4 py-2 rounded-lg font-bold text-sm uppercase tracking-wider transition-all whitespace-nowrap shadow font-['Barlow_Condensed'] ${
              !bracketSubmitted || (!isAdmin && isLocked) ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700' : 'bg-slate-700 text-white hover:bg-slate-600'
            }`}
          >
            Change Picks
          </button>
        </div>
      </div>

      <div className="bg-[#07132c]/90 border border-blue-900/60 rounded-xl p-3.5 text-xs text-blue-200 print:hidden">
        <h4 className="font-extrabold text-amber-300 uppercase tracking-wider mb-1.5 font-['Barlow_Condensed'] flex items-center gap-1.5 text-xs sm:text-sm">
          <Info className="w-4 h-4 text-amber-400 flex-shrink-0" />
          Tiebreaker Rules
        </h4>
        <ol className="space-y-1.5 list-decimal list-inside font-medium leading-relaxed text-slate-300 pl-1">
          <li>Exact guess on National Championship combined final score wins outright or splits tiebreaker prize.</li>
          <li>If no exact match, player closest to the actual score (above or below) wins.</li>
        </ol>
      </div>

    </div>
  );
}
