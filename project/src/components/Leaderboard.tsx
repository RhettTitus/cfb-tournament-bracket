import { useEffect, useState, useCallback } from 'react';
import { DollarSign, Trophy, Radio, Lock, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { supabase, syncLiveCfpGames, LiveGameInfo } from '../lib/supabase';

const teamAbbreviations: Record<string, string> = {
  'Air Force': 'AFA',
  Akron: 'AKR',
  Alabama: 'ALA',
  'Appalachian State': 'APP',
  Arizona: 'ARIZ',
  'Arizona State': 'ASU',
  Arkansas: 'ARK',
  'Arkansas State': 'ARST',
  Army: 'ARMY',
  Auburn: 'AUB',
  'Ball State': 'BALL',
  Baylor: 'BAY',
  'Boise State': 'BSU',
  'Boston College': 'BC',
  'Bowling Green': 'BGSU',
  Buffalo: 'BUFF',
  BYU: 'BYU',
  California: 'CAL',
  'Central Michigan': 'CMU',
  Charlotte: 'CLT',
  Cincinnati: 'CIN',
  Clemson: 'CLEM',
  'Coastal Carolina': 'CCU',
  Colorado: 'COLO',
  'Colorado State': 'CSU',
  Delaware: 'DEL',
  Duke: 'DUKE',
  'East Carolina': 'ECU',
  'Eastern Michigan': 'EMU',
  FIU: 'FIU',
  Florida: 'FLA',
  'Florida Atlantic': 'FAU',
  'Florida State': 'FSU',
  'Fresno State': 'FRES',
  Georgia: 'UGA',
  'Georgia Southern': 'GASO',
  'Georgia State': 'GAST',
  'Georgia Tech': 'GT',
  Hawaii: 'HAW',
  Houston: 'HOU',
  Illinois: 'ILL',
  Indiana: 'IND',
  Iowa: 'IOWA',
  'Iowa State': 'ISU',
  'Jacksonville State': 'JSU',
  'James Madison': 'JMU',
  Kansas: 'KU',
  'Kansas State': 'KSU',
  'Kennesaw State': 'KENN',
  'Kent State': 'KENT',
  Kentucky: 'UK',
  Liberty: 'LIB',
  Louisiana: 'UL',
  'Louisiana Tech': 'LT',
  Louisville: 'LOU',
  LSU: 'LSU',
  Marshall: 'MRSH',
  Maryland: 'MD',
  Memphis: 'MEM',
  'Miami (FL)': 'MIA',
  Miami: 'MIA',
  'Miami (OH)': 'M-OH',
  Michigan: 'MICH',
  'Michigan State': 'MSU',
  'Middle Tennessee': 'MTSU',
  Minnesota: 'MINN',
  'Mississippi State': 'MSST',
  Missouri: 'MIZ',
  'Missouri State': 'MOST',
  Navy: 'NAVY',
  'NC State': 'NCST',
  Nebraska: 'NEB',
  Nevada: 'NEV',
  'New Mexico': 'UNM',
  'New Mexico State': 'NMSU',
  'North Carolina': 'UNC',
  'North Texas': 'UNT',
  'Northern Illinois': 'NIU',
  Northwestern: 'NW',
  'Notre Dame': 'ND',
  Ohio: 'OHIO',
  'Ohio State': 'OSU',
  Oklahoma: 'OKLA',
  'Oklahoma State': 'OKST',
  'Old Dominion': 'ODU',
  'Ole Miss': 'MISS',
  Oregon: 'ORE',
  'Oregon State': 'ORST',
  Penn: 'PENN',
  'Penn State': 'PSU',
  Pittsburgh: 'PITT',
  Purdue: 'PUR',
  Rice: 'RICE',
  Rutgers: 'RUTG',
  'Sam Houston': 'SHSU',
  'San Diego State': 'SDSU',
  'San Jose State': 'SJSU',
  SMU: 'SMU',
  'South Alabama': 'USA',
  'South Carolina': 'SCAR',
  'South Florida': 'USF',
  'Southern Miss': 'USM',
  Stanford: 'STAN',
  Syracuse: 'CUSE',
  TCU: 'TCU',
  Temple: 'TEM',
  Tennessee: 'TENN',
  Texas: 'TEX',
  'Texas A&M': 'TAMU',
  'Texas State': 'TXST',
  'Texas Tech': 'TTU',
  Toledo: 'TOL',
  Troy: 'TROY',
  Tulane: 'TULN',
  Tulsa: 'TLSA',
  UAB: 'UAB',
  UCF: 'UCF',
  UCLA: 'UCLA',
  UConn: 'CONN',
  'UL Monroe': 'ULM',
  UMass: 'MASS',
  UNLV: 'UNLV',
  USC: 'USC',
  Utah: 'UTAH',
  'Utah State': 'USU',
  UTEP: 'UTEP',
  UTSA: 'UTSA',
  Vanderbilt: 'VAN',
  Virginia: 'UVA',
  'Virginia Tech': 'VT',
  'Wake Forest': 'WF',
  Washington: 'WASH',
  'Washington State': 'WSU',
  'West Virginia': 'WVU',
  'Western Kentucky': 'WKU',
  'Western Michigan': 'WMU',
  Wisconsin: 'WIS',
  Wyoming: 'WYO',
};

function getTeamAbbrev(name: string): string {
  if (teamAbbreviations[name]) return teamAbbreviations[name];
  const lower = name.trim().toLowerCase();
  const match = Object.entries(teamAbbreviations).find(([k]) => k.toLowerCase() === lower);
  if (match) return match[1];
  return name.trim().slice(0, 4).toUpperCase();
}

const pointValues = [2, 2, 2, 2, 4, 4, 4, 4, 8, 8, 16];

const roundNames = [
  'R1', 'R1', 'R1', 'R1',
  'QF', 'QF', 'QF', 'QF',
  'SF', 'SF',
  'Final',
];

interface LeaderboardGame {
  id: string;
  round: number;
  game_number: number;
  winner_id: string | null;
  team1_id: string | null;
  team2_id: string | null;
}

interface LeaderboardPick {
  user_name: string;
  game_id: string;
  picked_team_id: string;
  points_earned: number | null;
}

interface LeaderboardTeam {
  id: string;
  name: string;
}

interface PlayerScore {
  userName: string;
  totalPoints: number;
  maxPossiblePoints: number;
  tiebreaker: number | null;
  gameScores: string[];
  gamePoints: number[];
  gameHasWinner: boolean[];
  gameIsBusted: boolean[];
}

export default function Leaderboard() {
  const [playerScores, setPlayerScores] = useState<PlayerScore[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [totalPot, setTotalPot] = useState(0);
  const [adminTiebreaker, setAdminTiebreaker] = useState<number | null>(null);
  const [isTournamentComplete, setIsTournamentComplete] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [deadlineStr, setDeadlineStr] = useState<string | null>(null);
  const [liveGames, setLiveGames] = useState<LiveGameInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [zoomScale, setZoomScale] = useState(1);

  const loadLeaderboard = useCallback(async (showSpinner: boolean = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [settingsRes, usersRes, paymentsRes] = await Promise.all([
        supabase.from('tournament_settings').select('tiebreaker_score, deadline').limit(1).maybeSingle(),
        supabase.from('users').select('display_name, bracket_submitted, tiebreaker_score').eq('bracket_submitted', true),
        supabase.from('payments').select('amount').eq('paid', true),
      ]);

      if (usersRes.error) throw usersRes.error;
      if (paymentsRes.error) throw paymentsRes.error;

      const users = usersRes.data || [];
      setTotalPlayers(users.length);
      setTotalPot((paymentsRes.data || []).reduce((sum, payment) => sum + Number(payment.amount), 0));

      const deadlineVal = settingsRes.data?.deadline || null;
      setDeadlineStr(deadlineVal);

      const unlocked = deadlineVal ? new Date(deadlineVal) <= new Date() : false;
      setIsUnlocked(unlocked);

      if (!unlocked) {
        setPlayerScores([]);
        return;
      }

      const [picksRes, gamesRes, teamsRes] = await Promise.all([
        supabase.from('picks').select('user_name, game_id, picked_team_id, points_earned'),
        supabase.from('games').select('id, round, game_number, team1_id, team2_id, winner_id').order('round').order('game_number'),
        supabase.from('teams').select('id, name'),
      ]);

      if (picksRes.error) throw picksRes.error;
      if (gamesRes.error) throw gamesRes.error;
      if (teamsRes.error) throw teamsRes.error;

      const picks = (picksRes.data || []) as LeaderboardPick[];
      const games = (gamesRes.data || []) as LeaderboardGame[];
      const teams = (teamsRes.data || []) as LeaderboardTeam[];
      const teamById = new Map(teams.map((team) => [team.id, team]));

      const championshipGame = games.find((g) => g.round === 4 && g.game_number === 1);
      const isComplete = !!championshipGame?.winner_id;
      setIsTournamentComplete(isComplete);

      const resolvedWinnerIds = games.map((game) => game.winner_id);

      const eliminatedTeamIds = new Set<string>();
      games.forEach((g) => {
        if (g.winner_id) {
          if (g.team1_id && g.team1_id !== g.winner_id) eliminatedTeamIds.add(g.team1_id);
          if (g.team2_id && g.team2_id !== g.winner_id) eliminatedTeamIds.add(g.team2_id);
        }
      });

      const scores: PlayerScore[] = users.map((user) => {
        const userPicks = picks.filter((pick) => pick.user_name === user.display_name);

        const gameScores = games.map((game) => {
          const pick = userPicks.find((candidate) => candidate.game_id === game.id);
          if (!pick) return '-';
          const team = teamById.get(pick.picked_team_id);
          return team ? getTeamAbbrev(team.name) : '-';
        });

        const gamePoints = games.map((game, index) => {
          const pick = userPicks.find((candidate) => candidate.game_id === game.id);
          const actualWinner = resolvedWinnerIds[index];
          if (!pick || !actualWinner) return 0;
          return pick.picked_team_id === actualWinner ? pointValues[index] : 0;
        });

        const gameHasWinner = resolvedWinnerIds.map((winnerId) => !!winnerId);

        const gameIsBusted = games.map((game, index) => {
          const actualWinner = resolvedWinnerIds[index];
          if (actualWinner) return false;
          const pick = userPicks.find((candidate) => candidate.game_id === game.id);
          if (pick && eliminatedTeamIds.has(pick.picked_team_id)) {
            return true;
          }
          return false;
        });

        const totalPoints = gamePoints.reduce((sum, points) => sum + points, 0);

        const remainingPossible = games.reduce((sum, game, index) => {
          const actualWinner = resolvedWinnerIds[index];
          if (actualWinner) return sum;
          const isBusted = gameIsBusted[index];
          const pick = userPicks.find((candidate) => candidate.game_id === game.id);
          if (pick && !isBusted) {
            return sum + pointValues[index];
          }
          return sum;
        }, 0);

        const maxPossiblePoints = totalPoints + remainingPossible;

        return {
          userName: user.display_name,
          totalPoints,
          maxPossiblePoints,
          tiebreaker: user.tiebreaker_score,
          gameScores,
          gamePoints,
          gameHasWinner,
          gameIsBusted,
        };
      });

      scores.sort((a, b) => b.totalPoints - a.totalPoints || b.maxPossiblePoints - a.maxPossiblePoints || a.userName.localeCompare(b.userName));
      setPlayerScores(scores);
      setAdminTiebreaker(settingsRes.data?.tiebreaker_score ?? null);
    } catch (error) {
      console.error('Error loading leaderboard:', error);
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  const runLiveSync = useCallback(async () => {
    const { liveGames: latestLive, updatedCount } = await syncLiveCfpGames();
    setLiveGames(latestLive);
    if (updatedCount > 0) {
      await loadLeaderboard(false);
    }
  }, [loadLeaderboard]);

  useEffect(() => {
    loadLeaderboard(true).then(() => {
      runLiveSync();
    });

    const interval = setInterval(() => {
      loadLeaderboard(false);
      runLiveSync();
    }, 60000);

    return () => clearInterval(interval);
  }, [loadLeaderboard, runLiveSync]);

  if (loading) {
    return <div className="flex justify-center items-center h-96 text-gray-300 font-semibold">Loading leaderboard...</div>;
  }

  if (!isUnlocked) {
    return (
      <div className="p-4 sm:p-6 max-w-4xl mx-auto">
        <div className="mb-6 flex flex-wrap gap-4 justify-center">
          <div className="bg-blue-50 border-2 border-blue-300 rounded-lg p-4 text-center min-w-40 shadow-sm">
            <div className="text-xs text-blue-700 font-bold uppercase mb-1">Total Brackets</div>
            <div className="text-3xl font-black text-blue-900">{totalPlayers}</div>
          </div>

          <div className="bg-green-50 border-2 border-green-300 rounded-lg p-4 text-center min-w-40 shadow-sm">
            <DollarSign className="w-5 h-5 text-green-700 mx-auto mb-0.5" />
            <div className="text-xs text-green-700 font-bold uppercase mb-1">Current Pot</div>
            <div className="text-3xl font-black text-green-900">${totalPot.toFixed(2)}</div>
          </div>
        </div>

        <div className="bg-[#0b1b3d] border-2 border-amber-400/70 rounded-2xl p-8 text-center text-white shadow-xl">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-500/20 border border-amber-400/50 mb-4">
            <Lock className="w-7 h-7 text-amber-400" />
          </div>
          <h2 className="text-2xl font-black uppercase tracking-tight mb-2">
            Leaderboard Locked Until Kickoff
          </h2>
          <p className="text-sm text-blue-200 max-w-md mx-auto leading-relaxed">
            To keep everyone’s picks private, no one can view anyone else’s bracket picks until the countdown timer reaches zero.
          </p>
          {deadlineStr && (
            <p className="mt-4 text-xs font-bold text-amber-300 uppercase tracking-wider">
              Unlocks automatically on {new Date(deadlineStr).toLocaleString()}
            </p>
          )}
        </div>
      </div>
    );
  }

  const gamesCount = Math.min(playerScores[0]?.gameScores.length || pointValues.length, pointValues.length);
  const maxPoints = playerScores.length > 0 ? playerScores[0].totalPoints : 0;

  const topTiedPlayers = playerScores.filter((player) => player.totalPoints === maxPoints && maxPoints > 0);
  const hasAdminEnteredFinalScore = adminTiebreaker !== null && adminTiebreaker !== undefined && Number(adminTiebreaker) > 0;

  let winningPlayers: PlayerScore[] = [];

  if (topTiedPlayers.length === 1) {
    winningPlayers = topTiedPlayers;
  } else if (topTiedPlayers.length > 1) {
    if (isTournamentComplete && hasAdminEnteredFinalScore) {
      const withTiebreakers = topTiedPlayers.filter((p) => p.tiebreaker != null);
      if (withTiebreakers.length > 0) {
        const minDiff = Math.min(...withTiebreakers.map((p) => Math.abs((p.tiebreaker as number) - (adminTiebreaker as number))));
        winningPlayers = withTiebreakers.filter((p) => Math.abs((p.tiebreaker as number) - (adminTiebreaker as number)) === minDiff);
      } else {
        winningPlayers = topTiedPlayers;
      }
    } else {
      winningPlayers = topTiedPlayers;
    }
  }

  const winningNames = winningPlayers.map((p) => p.userName);
  const leaderNames = topTiedPlayers.map((p) => p.userName);
  const winnerCount = winningPlayers.length;
  const prizePerWinner = winnerCount > 0 ? totalPot / winnerCount : 0;

  const tiebreakerWinners = new Set<string>();
  if (isTournamentComplete && hasAdminEnteredFinalScore && playerScores.length > 0) {
    const playersWithTiebreaker = playerScores.filter((player) => player.tiebreaker != null);
    if (playersWithTiebreaker.length > 0) {
      const minDiff = Math.min(...playersWithTiebreaker.map((player) => Math.abs((player.tiebreaker as number) - (adminTiebreaker as number))));
      playersWithTiebreaker.forEach((player) => {
        if (Math.abs((player.tiebreaker as number) - (adminTiebreaker as number)) === minDiff) {
          tiebreakerWinners.add(player.userName);
        }
      });
    }
  }

  return (
    <div className="p-2 sm:p-4 max-w-[1400px] mx-auto">
      {liveGames.length > 0 && (
        <div className="mb-5 bg-[#0b1b3d] border border-blue-900/80 rounded-xl p-3 shadow-lg">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300 mb-2.5">
            <Radio className="w-4 h-4 text-red-400 animate-pulse" />
            Live Playoff Scoreboard (Auto-updates every 60s)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
            {liveGames.map((lg) => (
              <div key={lg.gameId} className="bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-white text-xs">
                <div className="flex justify-between items-center mb-1.5">
                  <span
                    className={`font-black uppercase text-[10px] px-1.5 py-0.5 rounded ${
                      lg.state === 'in'
                        ? 'bg-red-600 text-white'
                        : lg.completed
                        ? 'bg-green-700 text-white'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {lg.state === 'in' ? `LIVE • ${lg.statusText}` : lg.statusText}
                  </span>
                </div>
                <div className="flex justify-between items-center font-bold">
                  <span className="truncate mr-2">{lg.team1Name}</span>
                  <span className="font-mono text-sm text-amber-300">{lg.state === 'pre' ? '-' : lg.score1}</span>
                </div>
                <div className="flex justify-between items-center font-bold mt-0.5">
                  <span className="truncate mr-2">{lg.team2Name}</span>
                  <span className="font-mono text-sm text-amber-300">{lg.state === 'pre' ? '-' : lg.score2}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-3 justify-center">
        <div className="bg-blue-50 border-2 border-blue-300 rounded-lg p-3 text-center min-w-36 shadow-sm">
          <div className="text-xs text-blue-700 font-bold uppercase mb-0.5">Total Brackets</div>
          <div className="text-2xl font-bold text-blue-900">{totalPlayers}</div>
        </div>

        <div className="bg-green-50 border-2 border-green-300 rounded-lg p-3 text-center min-w-36 shadow-sm">
          <DollarSign className="w-5 h-5 text-green-700 mx-auto mb-0.5" />
          <div className="text-xs text-green-700 font-bold uppercase mb-1">Total Pot</div>
          <div className="text-2xl font-bold text-green-900">${totalPot.toFixed(2)}</div>
        </div>

        {playerScores.length > 0 && maxPoints > 0 && (
          <div
            className={`border-2 rounded-lg p-3 text-center min-w-48 shadow-sm transition-all ${
              isTournamentComplete ? 'bg-amber-100 border-amber-400' : 'bg-yellow-50 border-yellow-300'
            }`}
          >
            <Trophy className={`w-5 h-5 mx-auto mb-0.5 ${isTournamentComplete ? 'text-amber-600' : 'text-yellow-700'}`} />

            <div className="text-xs font-bold uppercase tracking-wider mb-0.5 text-yellow-800">
              {isTournamentComplete
                ? winnerCount > 1
                  ? 'Tournament Winners'
                  : 'Tournament Winner'
                : leaderNames.length > 1
                ? 'Current Leaders'
                : 'Current Leader'}
            </div>

            <div className="text-lg font-extrabold text-gray-900 leading-tight">
              {(isTournamentComplete ? winningNames : leaderNames).join(', ')}
            </div>

            <div className="text-xs font-semibold text-gray-700 mt-0.5">{maxPoints} pts</div>

            {isTournamentComplete && totalPot > 0 && (
              <div className="mt-1 pt-1 border-t border-amber-300/80">
                <span className="inline-block bg-green-600 text-white text-[11px] font-black px-2 py-0.5 rounded-full shadow-sm">
                  {winnerCount > 1
                    ? `Won $${prizePerWinner.toFixed(2)} each`
                    : `Won $${prizePerWinner.toFixed(2)}`}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Helpful Mobile Zoom Controls Bar */}
      <div className="flex items-center justify-between bg-amber-950/60 border border-amber-500/30 rounded-lg py-1.5 px-3 mb-2">
        <span className="text-[11px] font-bold text-amber-300">
          🔍 Zoom / Swipe to view leaderboard:
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoomScale((prev) => Math.max(0.5, prev - 0.15))}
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

      <div className="bg-white rounded-lg shadow-lg overflow-hidden border border-gray-300">
        <div className="overflow-x-auto touch-pan-x">
          <div style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top left', transition: 'transform 0.15s ease-out' }}>
            <table className="w-full border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-yellow-100 text-gray-900">
                <th className="px-1.5 py-1.5 border border-gray-300 text-center font-black text-[10px] leading-tight whitespace-normal max-w-[58px] bg-amber-100 text-slate-900">
                  Total<br />Possible<br />Points
                </th>
                <th className="px-2 py-1.5 border border-gray-300 text-center font-bold whitespace-nowrap">
                  Total<br />Pts
                </th>
                <th className="px-2.5 py-1.5 border border-gray-300 text-left font-bold whitespace-nowrap min-w-[120px]">
                  Name
                </th>
                {Array.from({ length: gamesCount }, (_, index) => (
                  <th
                    key={index}
                    className={`px-1.5 py-2 border border-gray-300 text-center font-bold text-xs whitespace-nowrap min-w-[46px] ${
                      index < 4
                        ? 'bg-blue-100'
                        : index < 8
                        ? 'bg-red-100'
                        : index < 10
                        ? 'bg-green-100'
                        : 'bg-orange-100'
                    }`}
                  >
                    <div className="text-slate-900 font-black text-xs">Game {index + 1}</div>
                    <div className="text-[10px] text-slate-700 font-bold uppercase">{roundNames[index]}</div>
                    <div className="text-[10px] text-amber-900 font-extrabold">{pointValues[index]} pts</div>
                  </th>
                ))}
                <th className="px-2 py-1.5 border border-gray-300 text-center font-bold whitespace-nowrap">
                  TB
                </th>
              </tr>
            </thead>
            <tbody>
              {playerScores.map((player) => {
                const isWinnerOrLeader = isTournamentComplete
                  ? winningNames.includes(player.userName)
                  : leaderNames.includes(player.userName);

                const isTiebreakerWinner = tiebreakerWinners.has(player.userName);

                return (
                  <tr key={player.userName} className="bg-white hover:bg-gray-50 transition-colors">
                    <td className="px-1.5 py-1 border border-gray-300 text-center font-black text-slate-700 bg-slate-50/80 whitespace-nowrap">
                      {player.maxPossiblePoints}
                    </td>

                    <td
                      className={`px-2 py-1.5 border border-gray-300 text-center font-bold ${
                        isWinnerOrLeader ? 'bg-green-400 text-gray-900' : 'text-gray-900'
                      }`}
                    >
                      {player.totalPoints}
                    </td>

                    <td
                      className={`px-2.5 py-1.5 border border-gray-300 whitespace-nowrap truncate max-w-[150px] ${
                        isWinnerOrLeader ? 'bg-green-400 text-gray-900 font-bold' : 'text-gray-900 font-semibold'
                      }`}
                    >
                      {player.userName}
                      {isTournamentComplete && winningNames.includes(player.userName) && (
                        <span className="ml-1 text-[10px] font-bold text-amber-800 bg-amber-200 px-1 py-0.2 rounded border border-amber-300">
                          Win
                        </span>
                      )}
                    </td>

                    {player.gameScores.slice(0, gamesCount).map((team, index) => {
                      const hasWinner = player.gameHasWinner[index];
                      const earnedPoints = player.gamePoints[index];
                      const isBusted = player.gameIsBusted[index];

                      let cellClass = 'text-gray-900';
                      if (hasWinner) {
                        cellClass = earnedPoints > 0 ? 'bg-green-400 text-gray-900 font-bold' : 'bg-red-400 text-gray-900';
                      } else if (isBusted) {
                        cellClass = 'bg-red-400 text-gray-900 font-bold';
                      } else if (team === '-') {
                        cellClass = 'text-gray-400';
                      }
                      return (
                        <td
                          key={index}
                          className={`px-1.5 py-1.5 border border-gray-300 text-center font-bold text-[11px] sm:text-xs tracking-tight whitespace-nowrap min-w-[46px] ${cellClass}`}
                        >
                          {team}
                        </td>
                      );
                    })}

                    <td
                      className={`px-2 py-1.5 border border-gray-300 text-center font-bold ${
                        isTiebreakerWinner ? 'bg-green-400 text-gray-900' : 'text-gray-900'
                      }`}
                    >
                      {player.tiebreaker ?? '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            </table>
          </div>
        </div>
      </div>

      {playerScores.length === 0 && <div className="text-center py-12 text-gray-400">No submitted brackets yet.</div>}
    </div>
  );
}
