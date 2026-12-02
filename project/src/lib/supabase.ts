import { createClient } from '@supabase/supabase-js';

// Hardcoded to prevent environment variable mismatch issues on Vercel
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
