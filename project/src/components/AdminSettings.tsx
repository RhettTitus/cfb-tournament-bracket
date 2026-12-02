import React, { useState, useEffect } from 'react';
import { supabase, TournamentSettings, Team, Game } from '../lib/supabase';

interface AdminSettingsProps {
  isAdmin: boolean;
}

const ALL_FBS_TEAMS = [
  'Air Force', 'Akron', 'Alabama', 'Appalachian State', 'Arizona', 'Arizona State', 'Arkansas', 'Arkansas State',
  'Army', 'Auburn', 'Ball State', 'Baylor', 'Boise State', 'Boston College', 'Bowling Green', 'Buffalo',
  'BYU', 'California', 'Central Michigan', 'Charlotte', 'Cincinnati', 'Clemson', 'Coastal Carolina', 'Colorado',
  'Colorado State', 'Duke', 'East Carolina', 'Eastern Michigan', 'FIU', 'Florida', 'Florida Atlantic', 'Florida State',
  'Fresno State', 'Georgia', 'Georgia Southern', 'Georgia State', 'Georgia Tech', 'Hawaii', 'Houston', 'Illinois',
  'Indiana', 'Iowa', 'Iowa State', 'James Madison', 'Kansas', 'Kansas State', 'Kent State', 'Kentucky',
  'Liberty', 'Louisiana', 'Louisiana Tech', 'Louisville', 'LSU', 'Marshall', 'Maryland', 'Memphis',
  'Miami (FL)', 'Miami (OH)', 'Michigan', 'Michigan State', 'Middle Tennessee', 'Minnesota', 'Mississippi State', 'Missouri',
  'Navy', 'NC State', 'Nebraska', 'Nevada', 'New Mexico', 'New Mexico State', 'North Carolina', 'North Texas',
  'Northern Illinois', 'Northwestern', 'Notre Dame', 'Ohio', 'Ohio State', 'Oklahoma', 'Oklahoma State', 'Old Dominion',
  'Ole Miss', 'Oregon', 'Oregon State', 'Penn State', 'Pittsburgh', 'Purdue', 'Rice', 'Rutgers',
  'Sam Houston', 'San Diego State', 'San Jose State', 'SMU', 'South Alabama', 'South Carolina', 'South Florida', 'Southern Miss',
  'Stanford', 'Syracuse', 'TCU', 'Temple', 'Tennessee', 'Texas', 'Texas A&M', 'Texas State',
  'Texas Tech', 'Toledo', 'Troy', 'Tulane', 'Tulsa', 'UAB', 'UCF', 'UCLA',
  'UConn', 'UL Monroe', 'UNLV', 'USC', 'Utah', 'Utah State', 'UTEP', 'UTSA',
  'Vanderbilt', 'Virginia', 'Virginia Tech', 'Wake Forest', 'Washington', 'Washington State', 'West Virginia', 'Western Kentucky',
  'Western Michigan', 'Wisconsin', 'Wyoming'
];

export default function AdminSettings({ isAdmin }: AdminSettingsProps) {
  const [settings, setSettings] = useState<TournamentSettings | null>(null);
  const [bannerYear, setBannerYear] = useState('');
  const [deadline, setDeadline] = useState('');
  const [teams, setTeams] = useState<Team[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'settings' | 'teams' | 'games' | 'players' | 'reset'>('settings');
  
  const [seedMap, setSeedMap] = useState<Record<number, string>>({
    1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '', 8: '', 9: '', 10: '', 11: '', 12: ''
  });

  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [editingWinner, setEditingWinner] = useState('');
  const [players, setPlayers] = useState<any[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [settingsRes, teamsRes, gamesRes, playersRes] = await Promise.all([
        supabase.from('tournament_settings').select('*').limit(1).maybeSingle(),
        supabase.from('teams').select('*'),
        supabase.from('games').select('*').order('round').order('game_number'),
        supabase.from('users').select('*'),
      ]);

      if (settingsRes.data) {
        setSettings(settingsRes.data);
        setBannerYear(settingsRes.data.banner_year);
        setDeadline(new Date(settingsRes.data.deadline).toISOString().slice(0, 16));
      }

      const loadedTeams = teamsRes.data || [];
      setTeams(loadedTeams);

      const map: Record<number, string> = { 1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '', 8: '', 9: '', 10: '', 11: '', 12: '' };
      loadedTeams.forEach(t => {
        const s = t.seed || t.rank;
        if (s && s >= 1 && s <= 12) map[s] = t.name;
      });
      setSeedMap(map);

      setGames(gamesRes.data || []);
      setPlayers(playersRes.data || []);
    } catch (e) {
      setMessage('Error loading data');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSeeds = async () => {
    try {
      await supabase.from('teams').delete().neq('id', '00000000-0000-0000-0000-000000000000');

      const rows = [];
      for (let i = 1; i <= 12; i++) {
        if (seedMap[i]) {
          rows.push({ name: seedMap[i], seed: i, rank: i });
        }
      }

      if (rows.length === 0) {
        setMessage('Error: Select at least one team.');
        return;
      }

      const { error } = await supabase.from('teams').insert(rows);
      if (error) throw error;

      setMessage('Playoff Seeds Saved Successfully!');
      loadData();
    } catch (e: any) {
      setMessage('Error: ' + e.message);
    }
  };

  const handleGenerate = async () => {
    try {
      const { data: dbTeams } = await supabase.from('teams').select('*').order('seed');
      if (!dbTeams || dbTeams.length < 12) {
        setMessage('Error: You must save all 12 seeds first.');
        return;
      }

      await supabase.from('games').delete().neq('id', '00000000-0000-0000-0000-000000000000');

      const mapId: Record<number, string> = {};
      dbTeams.forEach(t => { if (t.seed) mapId[t.seed] = t.id; });

      const newGames = [
        { round: 1, game_number: 1, team1_id: mapId[8], team2_id: mapId[9] },
        { round: 1, game_number: 2, team1_id: mapId[5], team2_id: mapId[12] },
        { round: 1, game_number: 3, team1_id: mapId[6], team2_id: mapId[11] },
        { round: 1, game_number: 4, team1_id: mapId[7], team2_id: mapId[10] },
        { round: 2, game_number: 1, team1_id: mapId[1] },
        { round: 2, game_number: 2, team1_id: mapId[4] },
        { round: 2, game_number: 3, team1_id: mapId[3] },
        { round: 2, game_number: 4, team1_id: mapId[2] },
        { round: 3, game_number: 1 },
        { round: 3, game_number: 2 },
        { round: 4, game_number: 1 },
      ];

      const { error } = await supabase.from('games').insert(newGames);
      if (error) throw error;

      setMessage('11-Game CFP Bracket Generated Successfully!');
      loadData();
    } catch (e: any) {
      setMessage('Error: ' + e.message);
    }
  };

  if (!isAdmin) return <div>Access Denied</div>;
  if (loading) return <div>Loading...</div>;

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto font-sans text-gray-900">
      <div className="flex gap-2 mb-6 flex-wrap">
        <button onClick={() => setActiveTab('teams')} className="px-5 py-2 rounded-lg font-bold text-sm bg-amber-500 text-slate-950">Configure Seeds (1-12)</button>
        <button onClick={() => setActiveTab('games')} className="px-5 py-2 rounded-lg font-bold text-sm bg-gray-200">Manage Games</button>
      </div>

      {message && <div className="mb-6 p-4 rounded-lg font-semibold bg-blue-50 text-blue-900">{message}</div>}

      {activeTab === 'teams' && (
        <div className="bg-white rounded-xl shadow-md p-6">
          <div className="flex gap-3 mb-6">
            <button onClick={handleSaveSeeds} className="flex-1 bg-blue-600 text-white font-bold py-3 rounded-lg">Save 12 Seeds</button>
            <button onClick={handleGenerate} className="flex-1 bg-amber-500 text-slate-950 font-black py-3 rounded-lg">Generate 11-Game Bracket</button>
          </div>

          <div className="space-y-3">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((s) => (
              <div key={s} className="flex items-center gap-4 bg-gray-50 p-3 rounded-xl border">
                <span className="w-24 font-black text-amber-700 text-sm">Seed #{s}</span>
                <select
                  value={seedMap[s] || ''}
                  onChange={(e) => setSeedMap({ ...seedMap, [s]: e.target.value })}
                  className="flex-1 px-4 py-2 border-2 rounded-lg font-bold text-gray-900 bg-white"
                >
                  <option value="">-- Choose FBS Team --</option>
                  {ALL_FBS_TEAMS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'games' && (
        <div className="bg-white rounded-xl shadow-md p-6 space-y-4">
          <h2 className="font-bold text-lg mb-2">Tournament Games</h2>
          {games.map((g) => {
            const t1 = teams.find(t => t.id === g.team1_id);
            const t2 = teams.find(t => t.id === g.team2_id);
            return (
              <div key={g.id} className="p-3 border rounded-lg flex justify-between items-center">
                <span>Round {g.round} - Game {g.game_number} ({t1?.name || 'TBD'} vs {t2?.name || 'TBD'})</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
