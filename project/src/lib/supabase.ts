import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ugkrwpktydzwgnazqrim.supabase.co';
const supabaseAnonKey = 'sb_publishable_0nptpd5QrgFgdwZ3aEnjsg_dmPeQVdy';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface User {
  id: string;
  display_name: string;
  email: string;
  is_admin: boolean;
  password?: string | null;
  created_at: string;
  tiebreaker_score?: number | null;
  bracket_submitted?: boolean;
}

export interface TournamentSettings {
  id: string;
  banner_year: string;
  deadline: string;
  tournament_started: boolean;
  updated_at: string;
  tiebreaker_score?: number | null;
}

export interface Team {
  id: string;
  name: string;
  seed: number;
  rank?: number;
  created_at: string;
}

export interface Game {
  id: string;
  round: number;
  game_number: number;
  team1_id: string | null;
  team2_id: string | null;
  winner_id: string | null;
  next_game_id: string | null;
  created_at: string;
  team1?: Team;
  team2?: Team;
  winner?: Team;
}

export interface Pick {
  id: string;
  user_id: string;
  game_id: string;
  picked_team_id: string;
  points_earned: number;
  created_at: string;
  updated_at: string;
  user?: User;
  game?: Game;
  picked_team?: Team;
}

export interface Payment {
  id: string;
  user_id: string;
  amount: number;
  paid: boolean;
  created_at: string;
  user?: User;
}

export interface LiveGameInfo {
  gameId: string;
  round: number;
  gameNumber: number;
  team1Name: string;
  team2Name: string;
  score1: string;
  score2: string;
  statusText: string;
  state: 'pre' | 'in' | 'post';
  completed: boolean;
}

const CFP_ADVANCEMENT_MAP: Record<
  string,
  { nextRound: number; nextGameNumber: number; slot: 'team1_id' | 'team2_id' }
> = {
  '1-1': { nextRound: 2, nextGameNumber: 1, slot: 'team2_id' },
  '1-2': { nextRound: 2, nextGameNumber: 2, slot: 'team2_id' },
  '1-3': { nextRound: 2, nextGameNumber: 3, slot: 'team2_id' },
  '1-4': { nextRound: 2, nextGameNumber: 4, slot: 'team2_id' },
  '2-1': { nextRound: 3, nextGameNumber: 1, slot: 'team1_id' },
  '2-2': { nextRound: 3, nextGameNumber: 1, slot: 'team2_id' },
  '2-3': { nextRound: 3, nextGameNumber: 2, slot: 'team1_id' },
  '2-4': { nextRound: 3, nextGameNumber: 2, slot: 'team2_id' },
  '3-1': { nextRound: 4, nextGameNumber: 1, slot: 'team1_id' },
  '3-2': { nextRound: 4, nextGameNumber: 1, slot: 'team2_id' },
};

const normalizeTeamStr = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’.]/g, '')
    .trim()
    .toLowerCase();

const LIVE_TEAM_ALIASES: Record<string, string[]> = {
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

function matchesEspnCompetitor(localTeamName: string, competitor: any): boolean {
  if (!localTeamName || !competitor?.team) return false;
  const normLocal = normalizeTeamStr(localTeamName);
  const candidates = new Set<string>([normLocal, ...(LIVE_TEAM_ALIASES[normLocal] || [])]);

  const espnNames = [
    competitor.team.location,
    competitor.team.shortDisplayName,
    competitor.team.displayName,
  ]
    .filter(Boolean)
    .map((n: string) => normalizeTeamStr(n));

  return espnNames.some((eName: string) => candidates.has(eName));
}

export async function syncLiveCfpGames(options?: {
  forceSync?: boolean;
}): Promise<{ liveGames: LiveGameInfo[]; updatedCount: number }> {
  try {
    const [gamesRes, teamsRes, settingsRes] = await Promise.all([
      supabase.from('games').select('*').order('round').order('game_number'),
      supabase.from('teams').select('*'),
      supabase.from('tournament_settings').select('*').limit(1).maybeSingle(),
    ]);

    const rawGames: Game[] = gamesRes.data || [];
    const teams: Team[] = teamsRes.data || [];
    const settings: TournamentSettings | null = settingsRes.data || null;

    if (rawGames.length === 0 || teams.length === 0) {
      return { liveGames: [], updatedCount: 0 };
    }

    const uniqueMap = new Map<string, Game>();
    rawGames.forEach((g) => uniqueMap.set(`${g.round}-${g.game_number}`, { ...g }));
    const games = Array.from(uniqueMap.values());
    const teamById = new Map(teams.map((t) => [t.id, t]));

    const deadlineTime = settings?.deadline ? new Date(settings.deadline).getTime() : 0;
    const deadlinePassed = deadlineTime > 0 && deadlineTime <= Date.now();
    const allowAutoAdvance = Boolean(options?.forceSync || deadlinePassed);

    // Determine postseason window based on deadline or current year
    const refDate = deadlineTime > 0 ? new Date(deadlineTime) : new Date();
    const cfpStartYear = refDate.getMonth() === 0 ? refDate.getFullYear() - 1 : refDate.getFullYear();

    const urls = [
      'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?seasontype=3&groups=80&limit=100',
      `https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?seasontype=3&groups=80&limit=100&dates=${cfpStartYear}1215-${cfpStartYear + 1}0125`,
    ];

    const responses = await Promise.all(
      urls.map((u) =>
        fetch(u)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      )
    );

    const eventById = new Map<string, any>();
    for (const json of responses) {
      for (const ev of json?.events || []) {
        if (ev?.id) eventById.set(ev.id, ev);
      }
    }

    const espnEvents = Array.from(eventById.values());
    const liveGames: LiveGameInfo[] = [];
    let updatedCount = 0;

    for (const game of games) {
      if (!game.team1_id || !game.team2_id) continue;
      const t1 = teamById.get(game.team1_id);
      const t2 = teamById.get(game.team2_id);
      if (!t1 || !t2) continue;

      for (const ev of espnEvents) {
        if (ev?.season?.type !== 3) continue;

        // Ignore prior-year postseason games unless forceSync is explicitly used
        if (!options?.forceSync && deadlineTime > 0 && ev.date) {
          const evTime = new Date(ev.date).getTime();
          if (evTime < deadlineTime - 48 * 60 * 60 * 1000) continue;
        }

        const comp = ev.competitions?.[0];
        const c0 = comp?.competitors?.[0];
        const c1 = comp?.competitors?.[1];
        if (!c0 || !c1) continue;

        let cFor1: any = null;
        let cFor2: any = null;

        if (matchesEspnCompetitor(t1.name, c0) && matchesEspnCompetitor(t2.name, c1)) {
          cFor1 = c0;
          cFor2 = c1;
        } else if (matchesEspnCompetitor(t1.name, c1) && matchesEspnCompetitor(t2.name, c0)) {
          cFor1 = c1;
          cFor2 = c0;
        } else {
          continue;
        }

        const statusType = comp?.status?.type || {};
        const state: 'pre' | 'in' | 'post' =
          statusType.state === 'in' || statusType.state === 'post' ? statusType.state : 'pre';
        const completed = Boolean(statusType.completed);
        const score1 = String(cFor1.score ?? '0');
        const score2 = String(cFor2.score ?? '0');
        const statusText = String(statusType.shortDetail || statusType.detail || '');

        liveGames.push({
          gameId: game.id,
          round: game.round,
          gameNumber: game.game_number,
          team1Name: t1.name,
          team2Name: t2.name,
          score1,
          score2,
          statusText,
          state,
          completed,
        });

        // Auto-save winner & advance bracket when game is Final
        if (completed && allowAutoAdvance) {
          const s1Num = Number(score1);
          const s2Num = Number(score2);
          const t1Won = cFor1.winner === true || (cFor2.winner !== true && s1Num > s2Num);
          const t2Won = cFor2.winner === true || (cFor1.winner !== true && s2Num > s1Num);
          const winnerId = t1Won ? game.team1_id : t2Won ? game.team2_id : null;

          if (winnerId && game.winner_id !== winnerId) {
            await supabase.from('games').update({ winner_id: winnerId }).eq('id', game.id);
            game.winner_id = winnerId;
            updatedCount++;
          }

          if (winnerId) {
            const nextMapping = CFP_ADVANCEMENT_MAP[`${game.round}-${game.game_number}`];
            if (nextMapping) {
              const nextGame = games.find(
                (g) => g.round === nextMapping.nextRound && g.game_number === nextMapping.nextGameNumber
              );
              if (nextGame && nextGame[nextMapping.slot] !== winnerId) {
                await supabase
                  .from('games')
                  .update({ [nextMapping.slot]: winnerId })
                  .eq('id', nextGame.id);
                nextGame[nextMapping.slot] = winnerId;
                updatedCount++;
              }
            }

            if (game.round === 4 && settings) {
              const combined = s1Num + s2Num;
              if (!isNaN(combined) && combined > 0 && settings.tiebreaker_score !== combined) {
                await supabase
                  .from('tournament_settings')
                  .update({ tiebreaker_score: combined })
                  .eq('id', settings.id);
                settings.tiebreaker_score = combined;
                updatedCount++;
              }
            }
          }
        }

        break;
      }
    }

    return { liveGames, updatedCount };
  } catch (err) {
    console.error('Error syncing live CFP games:', err);
    return { liveGames: [], updatedCount: 0 };
  }
}
