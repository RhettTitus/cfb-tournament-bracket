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

const ADVANCEMENT_MAP: Record<string, { nextRound: number; nextGameNumber: number; slot: 'team1_id' | 'team2_id' }> = {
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

export default function AdminSettings({ isAdmin }: AdminSettingsProps) {
  const [settings, setSettings] = useState<TournamentSettings | null>(null);
  const [bannerYear, setBannerYear] = useState('');
  const [deadline, setDeadline] = useState('');
  const [teams, setTeams] = useState<Team[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'settings' | 'teams' | 'games' | 'players' | 'reset'>('settings');
  const [bulkRanks, setBulkRanks] = useState<Record<string, number | ''>>({});
  const [teamNames, setTeamNames] = useState<Record<string, string>>({});
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [editingWinner, setEditingWinner] = useState('');
  const [players, setPlayers] = useState<any[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [tiebreakerScore, setTiebreakerScore] = useState<number | ''>('');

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
        supabase.from('users').select('*').order('created_at'),
      ]);

      if (settingsRes.data) {
        setSettings(settingsRes.data);
        setBannerYear(settingsRes.data.banner_year);
        const deadlineDate = new Date(settingsRes.data.deadline);
        setDeadline(deadlineDate.toISOString().slice(0, 16));
        setTiebreakerScore(settingsRes.data.tiebreaker_score ?? '');
      }

      const loadedTeams = teamsRes.data || [];
      loadedTeams.sort((a, b) => (Number(a.rank || a.seed) || 0) - (Number(b.rank || b.seed) || 0));
      setTeams(loadedTeams);

      const rankMap: Record<string, number | ''> = {};
      const nameMap: Record<string, string> = {};
      loadedTeams.forEach((team) => {
        rankMap[team.id] = team.rank ?? team.seed ?? '';
        nameMap[team.id] = team.name || '';
      });
      setBulkRanks(rankMap);
      setTeamNames(nameMap);

      const uniqueGameMap = new Map<string, Game>();
      (gamesRes.data || []).forEach((g) => uniqueGameMap.set(`${g.round}-${g.game_number}`, g));
      setGames(Array.from(uniqueGameMap.values()));

      setPlayers(playersRes.data || []);
    } catch (error) {
      setMessage('Error loading data');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!isAdmin || !settings) return;
    try {
      await supabase.from('tournament_settings').update({ banner_year: bannerYear, deadline: new Date(deadline).toISOString() }).eq('id', settings.id);
      setMessage('Settings saved successfully!');
      await loadData();
    } catch (error) {
      setMessage('Error saving settings');
    }
  };

  const handleSaveAllTeams = async () => {
    try {
      for (const [teamId, rank] of Object.entries(bulkRanks)) {
        const val = rank === '' ? null : Number(rank);
        const nameVal = teamNames[teamId] || 'TBD';
        await supabase.from('teams').update({ rank: val, seed: val, name: nameVal }).eq('id', teamId);
      }
      setMessage('All team updates & seeds saved successfully!');
      await loadData();
    } catch (error) {
      setMessage('Error saving team updates');
    }
  };

  const handleGenerateBracket = async () => {
    try {
      const activeTeams = teams.map((t, idx) => ({
        ...t,
        name: teamNames[t.id] || t.name,
        sortVal: Number(bulkRanks[t.id] ?? t.rank ?? t.seed ?? idx + 1)
      }));
      
      activeTeams.sort((a, b) => a.sortVal - b.sortVal);

      if (activeTeams.length < 12) {
        setMessage(`Error: Need at least 12 teams in the database. Found ${activeTeams.length}.`);
        return;
      }

      await supabase.from('games').delete().neq('id', '00000000-0000-0000-0000-000000000000');

      const allGames = [
        { round: 1, game_number: 1, team1_id: activeTeams[7].id, team2_id: activeTeams[8].id, winner_id: null },
        { round: 1, game_number: 2, team1_id: activeTeams[4].id, team2_id: activeTeams[11].id, winner_id: null },
        { round: 1, game_number: 3, team1_id: activeTeams[5].id, team2_id: activeTeams[10].id, winner_id: null },
        { round: 1, game_number: 4, team1_id: activeTeams[6].id, team2_id: activeTeams[9].id, winner_id: null },
        { round: 2, game_number: 1, team1_id: activeTeams[0].id, team2_id: null, winner_id: null },
        { round: 2, game_number: 2, team1_id: activeTeams[3].id, team2_id: null, winner_id: null },
        { round: 2, game_number: 3, team1_id: activeTeams[2].id, team2_id: null, winner_id: null },
        { round: 2, game_number: 4, team1_id: activeTeams[1].id, team2_id: null, winner_id: null },
        { round: 3, game_number: 1, team1_id: null, team2_id: null, winner_id: null },
        { round: 3, game_number: 2, team1_id: null, team2_id: null, winner_id: null },
        { round: 4, game_number: 1, team1_id: null, team2_id: null, winner_id: null },
      ];

      const { error } = await supabase.from('games').insert(allGames);
      if (error) throw error;

      setMessage('12-team CFP bracket generated successfully!');
      await loadData();
    } catch (error: any) {
      setMessage('Error generating bracket: ' + (error.message || error));
    }
  };

  const handleSaveWinner = async (game: Game) => {
    try {
      const newWinnerId = editingWinner || null;
      await supabase.from('games').update({ winner_id: newWinnerId }).eq('id', game.id);

      const nextMapping = ADVANCEMENT_MAP[`${game.round}-${game.game_number}`];
      if (nextMapping) {
        const nextGame = games.find((g) => g.round === nextMapping.nextRound && g.game_number === nextMapping.nextGameNumber);
        if (nextGame) {
          await supabase.from('games').update({ [nextMapping.slot]: newWinnerId }).eq('id', nextGame.id);
        }
      }

      if (game.round === 4 && tiebreakerScore !== '' && settings) {
        await supabase.from('tournament_settings').update({ tiebreaker_score: tiebreakerScore }).eq('id', settings.id);
      }

      setMessage('Winner saved!');
      setEditingGameId(null);
      await loadData();
    } catch (error) {
      setMessage('Error saving winner');
    }
  };

  const handleDeletePlayer = async (playerId: string, playerName: string) => {
    if (!confirm(`Delete ${playerName}?`)) return;
    try {
      await supabase.from('picks').delete().eq('user_name', playerName);
      await supabase.from('payments').delete().eq('user_name', playerName);
      await supabase.from('users').delete().eq('id', playerId);
      setMessage(`Player "${playerName}" deleted.`);
      await loadData();
    } catch (error) {
      setMessage('Error deleting player.');
    }
  };

  const handleResetTournament = async () => {
    try {
      await supabase.from('picks').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('payments').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('users').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('games').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      setMessage('Tournament reset complete.');
      setConfirmReset(false);
      await loadData();
    } catch (error) {
      setMessage('Error resetting tournament');
    }
  };

  if (!isAdmin) return <div className="p-6 max-w-4xl mx-auto"><div className="bg-red-50 p-6 text-center text-red-800 font-semibold">Access Denied</div></div>;
  if (loading) return <div className="flex justify-center items-center h-96">Loading settings...</div>;

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto font-sans">
      <div className="flex gap-2 mb-6 flex-wrap">
        <button onClick={() => setActiveTab('settings')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'settings' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'bg-gray-200 text-gray-800'}`}>Settings</button>
        <button onClick={() => setActiveTab('teams')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'teams' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'bg-gray-200 text-gray-800'}`}>Teams</button>
        <button onClick={() => setActiveTab('games')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'games' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'bg-gray-200 text-gray-800'}`}>Games</button>
        <button onClick={() => setActiveTab('players')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'players' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'bg-gray-200 text-gray-800'}`}>Players</button>
        <button onClick={() => setActiveTab('reset')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'reset' ? 'bg-red-600 text-white shadow' : 'bg-gray-200 text-gray-800'}`}>Reset</button>
      </div>

      {message && <div className={`mb-6 p-4 rounded-lg font-semibold ${message.includes('Error') ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'}`}>{message}</div>}

      {activeTab === 'settings' && (
        <div className="bg-white rounded-xl shadow-md p-6 space-y-6 text-gray-900">
          <div><label className="block text-sm font-bold mb-2">Tournament Year</label><input type="text" value={bannerYear} onChange={(e) => setBannerYear(e.target.value)} className="w-full px-4 py-2 border-2 rounded-lg" /></div>
          <div><label className="block text-sm font-bold mb-2">Deadline</label><input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full px-4 py-2 border-2 rounded-lg" /></div>
          <button onClick={handleSaveSettings} className="w-full bg-amber-500 text-slate-950 font-black py-3 rounded-lg">Save Settings</button>
        </div>
      )}

      {activeTab === 'teams' && (
        <div className="bg-white rounded-xl shadow-md p-6 text-gray-900">
          <div className="flex gap-3 flex-wrap mb-4">
            <button onClick={handleSaveAllTeams} className="flex-1 font-bold py-3 bg-blue-600 text-white rounded-lg">Save Team Names & Seeds</button>
            <button onClick={handleGenerateBracket} className="flex-1 font-bold py-3 bg-amber-500 text-slate-950 font-black rounded-lg">Generate 11-Game Bracket</button>
          </div>
          <p className="text-xs text-gray-500 mb-4">💡 Tip: Click any team name box, start typing to filter all FBS teams, and press Enter or select to choose them quickly!</p>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 text-left text-xs uppercase text-gray-500">
                <th className="pb-2">Team Name (Type to search FBS)</th>
                <th className="pb-2 w-36">Seed</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((team) => (
                <tr key={team.id} className="border-b">
                  <td className="px-2 py-2">
                    <input
                      type="text"
                      list="fbs-teams-list"
                      value={teamNames[team.id] ?? team.name ?? ''}
                      onChange={(e) => setTeamNames({ ...teamNames, [team.id]: e.target.value })}
                      className="w-full px-3 py-1.5 border-2 rounded-lg font-bold text-gray-900"
                      placeholder="Type team name..."
                    />
                  </td>
                  <td className="px-2 py-2">
                    <select
                      value={bulkRanks[team.id] ?? team.seed ?? ''}
                      onChange={(e) => setBulkRanks({ ...bulkRanks, [team.id]: e.target.value === '' ? '' : parseInt(e.target.value) })}
                      className="w-full px-2 py-1.5 border-2 rounded-lg font-bold"
                    >
                      <option value="">-</option>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>Seed #{n}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <datalist id="fbs-teams-list">
            {ALL_FBS_TEAMS.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
      )}

      {activeTab === 'games' && (
        <div className="bg-white rounded-xl shadow-md p-6 text-gray-900">
          {games.map((game) => {
            const t1 = teams.find((t) => t.id === game.team1_id);
            const t2 = teams.find((t) => t.id === game.team2_id);
            const winnerTeam = teams.find((t) => t.id === game.winner_id);
            return (
              <div key={game.id} className="border-2 rounded-lg p-4 mb-4">
                <div className="flex justify-between items-center mb-3">
                  <span className="font-bold">Round {game.round} - Game {game.game_number}</span>
                  <button onClick={() => { setEditingGameId(game.id); setEditingWinner(game.winner_id || ''); }} className="px-3 py-1 bg-amber-100 text-amber-900 rounded font-bold">Edit</button>
                </div>
                {editingGameId === game.id ? (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <select value={editingWinner} onChange={(e) => setEditingWinner(e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold">
                        <option value="">TBD</option>
                        {t1 && <option value={t1.id}>{t1.name}</option>}
                        {t2 && <option value={t2.id}>{t2.name}</option>}
                      </select>
                      <button onClick={() => handleSaveWinner(game)} className="px-4 py-2 bg-green-600 text-white rounded-lg font-bold">Save</button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex justify-between px-4 py-2 bg-gray-50 rounded-lg font-bold">
                      <span>{t1?.name || 'TBD'}</span><span>VS</span><span>{t2?.name || 'TBD'}</span>
                    </div>
                    {winnerTeam && <div className="mt-2 text-xs font-bold text-green-700 bg-green-50 px-3 py-1.5 rounded">🏆 Winner: {winnerTeam.name}</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'players' && (
        <div className="bg-white rounded-xl shadow-md p-6 text-gray-900">
          {players.map((p) => (
            <div key={p.id} className="flex justify-between p-3 border-b items-center">
              <span className="font-bold">{p.display_name}</span>
              <button onClick={() => handleDeletePlayer(p.id, p.display_name)} className="bg-red-100 px-3 py-1.5 rounded-lg text-xs font-bold text-red-800">Delete</button>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'reset' && (
        <div className="bg-white rounded-xl shadow-md p-6">
          {!confirmReset ? <button onClick={() => setConfirmReset(true)} className="w-full bg-red-600 text-white font-bold py-3 rounded-lg">Reset Tournament Data</button> : <button onClick={handleResetTournament} className="w-full bg-red-800 text-white font-bold py-3 rounded-lg">Confirm Delete</button>}
        </div>
      )}
    </div>
  );
}
