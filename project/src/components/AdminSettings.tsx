import { useState, useEffect } from 'react';
import { supabase, TournamentSettings, Team, Game } from '../lib/supabase';

interface AdminSettingsProps {
  isAdmin: boolean;
}

// 12-Team CFP Advancement Logic
const ADVANCEMENT_MAP: Record<string, { nextRound: number; nextGameNumber: number; slot: 'team1_id' | 'team2_id' }> = {
  '1-1': { nextRound: 2, nextGameNumber: 1, slot: 'team2_id' }, // Winner 8/9 -> plays #1 in QF1
  '1-2': { nextRound: 2, nextGameNumber: 2, slot: 'team2_id' }, // Winner 5/12 -> plays #4 in QF2
  '1-3': { nextRound: 2, nextGameNumber: 3, slot: 'team2_id' }, // Winner 6/11 -> plays #3 in QF3
  '1-4': { nextRound: 2, nextGameNumber: 4, slot: 'team2_id' }, // Winner 7/10 -> plays #2 in QF4
  '2-1': { nextRound: 3, nextGameNumber: 1, slot: 'team1_id' }, // QF1 -> Semi 1
  '2-2': { nextRound: 3, nextGameNumber: 1, slot: 'team2_id' }, // QF2 -> Semi 1
  '2-3': { nextRound: 3, nextGameNumber: 2, slot: 'team1_id' }, // QF3 -> Semi 2
  '2-4': { nextRound: 3, nextGameNumber: 2, slot: 'team2_id' }, // QF4 -> Semi 2
  '3-1': { nextRound: 4, nextGameNumber: 1, slot: 'team1_id' }, // Semi 1 -> Championship
  '3-2': { nextRound: 4, nextGameNumber: 1, slot: 'team2_id' }, // Semi 2 -> Championship
};

export default function AdminSettings({ isAdmin }: AdminSettingsProps) {
  const [settings, setSettings] = useState<TournamentSettings | null>(null);
  const [bannerYear, setBannerYear] = useState('');
  const [deadline, setDeadline] = useState('');
  const [teams, setTeams] = useState<Team[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'settings' | 'teams' | 'games' | 'players' | 'reset'>('settings');
  const [bulkRanks, setBulkRanks] = useState<Record<string, number | ''>>({});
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
      loadedTeams.sort((a, b) => (Number(a.rank) || 0) - (Number(b.rank) || 0));
      setTeams(loadedTeams);

      const rankMap: Record<string, number | ''> = {};
      loadedTeams.forEach((team) => { rankMap[team.id] = team.rank ?? ''; });
      setBulkRanks(rankMap);

      const uniqueGameMap = new Map<string, Game>();
      (gamesRes.data || []).forEach((g) => uniqueGameMap.set(`${g.round}-${g.game_number}`, g));
      setGames(Array.from(uniqueGameMap.values()));

      setPlayers(playersRes.data || []);
    } catch (error) {
      console.error('Error loading admin data:', error);
      setMessage('Error loading data');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!isAdmin || !settings) return;
    setSaving(true);
    try {
      await supabase.from('tournament_settings').update({ banner_year: bannerYear, deadline: new Date(deadline).toISOString() }).eq('id', settings.id);
      setMessage('Settings saved successfully!');
      await loadData();
    } catch (error) {
      setMessage('Error saving settings');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAllRanks = async () => {
    setSaving(true);
    try {
      await supabase.from('teams').update({ rank: null }).neq('id', '00000000-0000-0000-0000-000000000000');
      for (const [teamId, rank] of Object.entries(bulkRanks)) {
        const rankValue = rank === '' ? null : Number(rank);
        if (rankValue !== null) await supabase.from('teams').update({ rank: rankValue }).eq('id', teamId);
      }
      setMessage('All 12 seeds saved successfully!');
      await loadData();
    } catch (error) {
      setMessage('Error saving team seeds');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateBracket = async () => {
    setSaving(true);
    try {
      const rankedTeams = teams.filter((t) => t.rank).sort((a, b) => (Number(a.rank) || 0) - (Number(b.rank) || 0));
      if (rankedTeams.length < 12) {
        setMessage(`Requires 12 seeded teams. Only ${rankedTeams.length} ranked.`);
        setSaving(false);
        return;
      }

      await supabase.from('games').delete().neq('id', '00000000-0000-0000-0000-000000000000');

      // 12-Team CFP Structure: 11 games total
      const allGames = [
        // Round 1: Campus Matchups
        { round: 1, game_number: 1, team1_id: rankedTeams[7].id, team2_id: rankedTeams[8].id, winner_id: null },   // #8 vs #9
        { round: 1, game_number: 2, team1_id: rankedTeams[4].id, team2_id: rankedTeams[11].id, winner_id: null },  // #5 vs #12
        { round: 1, game_number: 3, team1_id: rankedTeams[5].id, team2_id: rankedTeams[10].id, winner_id: null },  // #6 vs #11
        { round: 1, game_number: 4, team1_id: rankedTeams[6].id, team2_id: rankedTeams[9].id, winner_id: null },   // #7 vs #10

        // Round 2: Quarterfinals (NY6 Bowls) - Top 4 seeds have byes
        { round: 2, game_number: 1, team1_id: rankedTeams[0].id, team2_id: null, winner_id: null }, // #1 vs Winner 8/9
        { round: 2, game_number: 2, team1_id: rankedTeams[3].id, team2_id: null, winner_id: null }, // #4 vs Winner 5/12
        { round: 2, game_number: 3, team1_id: rankedTeams[2].id, team2_id: null, winner_id: null }, // #3 vs Winner 6/11
        { round: 2, game_number: 4, team1_id: rankedTeams[1].id, team2_id: null, winner_id: null }, // #2 vs Winner 7/10

        // Round 3: Semifinals
        { round: 3, game_number: 1, team1_id: null, team2_id: null, winner_id: null },
        { round: 3, game_number: 2, team1_id: null, team2_id: null, winner_id: null },

        // Round 4: National Championship
        { round: 4, game_number: 1, team1_id: null, team2_id: null, winner_id: null },
      ];

      await supabase.from('games').insert(allGames);
      setMessage('12-team CFP bracket generated with 11 games!');
      await loadData();
    } catch (error) {
      setMessage('Error generating bracket');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWinner = async (game: Game) => {
    setSaving(true);
    try {
      const newWinnerId = editingWinner || null;
      
      const { error: updateError } = await supabase
        .from('games')
        .update({ winner_id: newWinnerId })
        .eq('id', game.id);

      if (updateError) throw updateError;

      const nextMapping = ADVANCEMENT_MAP[`${game.round}-${game.game_number}`];
      if (nextMapping) {
        const nextGame = games.find((g) => g.round === nextMapping.nextRound && g.game_number === nextMapping.nextGameNumber);
        if (nextGame) {
          const updatePayload: Record<string, any> = { [nextMapping.slot]: newWinnerId };
          if (nextGame.winner_id && nextGame.winner_id !== newWinnerId && game.winner_id === nextGame.winner_id) {
            updatePayload.winner_id = null;
          }
          await supabase.from('games').update(updatePayload).eq('id', nextGame.id);
        }
      }

      if (game.round === 4 && tiebreakerScore !== '' && settings) {
        await supabase.from('tournament_settings').update({ tiebreaker_score: tiebreakerScore }).eq('id', settings.id);
      }

      setMessage(newWinnerId ? 'Winner saved & leaderboard updated!' : 'Game result cleared.');
      setEditingGameId(null);
      await loadData();
    } catch (error) {
      console.error('Error saving winner:', error);
      setMessage('Error saving winner');
    } finally {
      setSaving(false);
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
    setSaving(true);
    try {
      await supabase.from('picks').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('payments').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('users').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('games').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('teams').update({ rank: null }).neq('id', '00000000-0000-0000-0000-000000000000');
      setMessage('Tournament reset complete.');
      setConfirmReset(false);
      await loadData();
    } catch (error) {
      setMessage('Error resetting tournament');
    } finally {
      setSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="bg-red-50 border-2 border-red-300 rounded-lg p-6 text-center">
          <p className="text-red-800 font-semibold">Access Denied: Administrator privileges required</p>
        </div>
      </div>
    );
  }

  if (loading) return <div className="flex justify-center items-center h-96 text-gray-600 font-semibold">Loading settings...</div>;

  const selectedSeeds = Object.values(bulkRanks).filter((r) => r !== '');

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto font-sans">
      <div className="flex gap-2 mb-6 flex-wrap">
        <button onClick={() => setActiveTab('settings')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'settings' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'bg-gray-200 text-gray-800'}`}>Settings</button>
        <button onClick={() => setActiveTab('teams')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'teams' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'bg-gray-200 text-gray-800'}`}>Teams</button>
        <button onClick={() => setActiveTab('games')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'games' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'bg-gray-200 text-gray-800'}`}>Games</button>
        <button onClick={() => setActiveTab('players')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'players' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'bg-gray-200 text-gray-800'}`}>Players</button>
        <button onClick={() => setActiveTab('reset')} className={`px-5 py-2 rounded-lg font-bold text-sm ${activeTab === 'reset' ? 'bg-red-600 text-white shadow' : 'bg-gray-200 text-gray-800'}`}>Reset</button>
      </div>

      {message && <div className={`mb-6 p-4 rounded-lg font-semibold ${message.includes('Error') ? 'bg-red-50 text-red-800 border border-red-300' : 'bg-green-50 text-green-800 border border-green-300'}`}>{message}</div>}

      {activeTab === 'settings' && (
        <div className="bg-white rounded-xl shadow-md p-6 space-y-6 text-gray-900">
          <div><label className="block text-sm font-bold mb-2">Tournament Year</label><input type="text" value={bannerYear} onChange={(e) => setBannerYear(e.target.value)} className="w-full px-4 py-2 border-2 rounded-lg" /></div>
          <div><label className="block text-sm font-bold mb-2">First Round Kickoff Deadline</label><input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full px-4 py-2 border-2 rounded-lg" /></div>
          <button onClick={handleSaveSettings} className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black py-3 rounded-lg">Save Settings</button>
        </div>
      )}

      {activeTab === 'teams' && (
        <div className="bg-white rounded-xl shadow-md p-6 text-gray-900">
          <div className="flex gap-3 flex-wrap mb-4">
            <button onClick={handleSaveAllRanks} className="flex-1 font-bold py-3 bg-blue-600 text-white rounded-lg">Save 12 Seeds</button>
            <button onClick={handleGenerateBracket} className="flex-1 font-bold py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-lg">Generate 11-Game CFP Bracket</button>
          </div>
          <table className="w-full border-collapse">
            <tbody>
              {[...teams].sort((a, b) => a.name.localeCompare(b.name)).map((team) => (
                <tr key={team.id} className="border-b">
                  <td className="px-4 py-2 font-bold">{team.name}</td>
                  <td className="px-4 py-2">
                    <select
                      value={bulkRanks[team.id] ?? ''}
                      onChange={(e) => setBulkRanks({ ...bulkRanks, [team.id]: e.target.value === '' ? '' : parseInt(e.target.value) })}
                      className="px-2 py-1 border rounded font-bold"
                    >
                      <option value="">-</option>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
                        const isSelectedElsewhere = selectedSeeds.includes(n) && bulkRanks[team.id] !== n;
                        if (isSelectedElsewhere) return null;
                        return <option key={n} value={n}>Seed #{n}</option>;
                      })}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
                  <span className="font-bold">
                    {game.round === 4
                      ? 'National Championship Game'
                      : game.round === 3
                      ? `Semifinal Game ${game.game_number}`
                      : game.round === 2
                      ? `Quarterfinal Game ${game.game_number}`
                      : `First Round Game ${game.game_number}`}
                  </span>
                  <button onClick={() => { setEditingGameId(game.id); setEditingWinner(game.winner_id || ''); }} className="px-3 py-1 bg-amber-100 text-amber-900 rounded font-bold">Edit</button>
                </div>

                {editingGameId === game.id ? (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <select value={editingWinner} onChange={(e) => setEditingWinner(e.target.value)} className="w-full border-2 p-2 rounded-lg font-bold">
                        <option value="">TBD (Select Winner)</option>
                        {t1 && <option value={t1.id}>{t1.name}</option>}
                        {t2 && <option value={t2.id}>{t2.name}</option>}
                      </select>
                      <button onClick={() => handleSaveWinner(game)} className="px-4 py-2 bg-green-600 text-white rounded-lg font-bold">Save</button>
                    </div>

                    {game.round === 4 && (
                      <div className="pt-2 border-t">
                        <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Championship Final Score (Tiebreaker):</label>
                        <input
                          type="number"
                          value={tiebreakerScore}
                          onChange={(e) => setTiebreakerScore(e.target.value === '' ? '' : parseInt(e.target.value))}
                          placeholder="e.g. 58"
                          className="w-full border-2 p-2 rounded-lg font-bold"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <div className="flex justify-between px-4 py-2 bg-gray-50 rounded-lg font-bold">
                      <span>{t1?.name || 'TBD'}</span>
                      <span>VS</span>
                      <span>{t2?.name || 'TBD'}</span>
                    </div>
                    {winnerTeam && (
                      <div className="mt-2 text-xs font-bold text-green-700 bg-green-50 px-3 py-1.5 rounded flex items-center gap-1">
                        <span>🏆 Winner: {winnerTeam.name}</span>
                      </div>
                    )}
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
              <div className="flex gap-2">
                <button onClick={async () => { await supabase.from('users').update({ password: null }).eq('display_name', p.display_name); setMessage('Password Reset'); }} className="bg-amber-100 px-3 py-1.5 rounded-lg text-xs font-bold text-amber-800">Reset PW</button>
                <button onClick={() => handleDeletePlayer(p.id, p.display_name)} className="bg-red-100 px-3 py-1.5 rounded-lg text-xs font-bold text-red-800">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'reset' && (
        <div className="bg-white rounded-xl shadow-md p-6">
          {!confirmReset ? (
            <button onClick={() => setConfirmReset(true)} className="w-full bg-red-600 text-white font-bold py-3 rounded-lg">Reset Tournament Data</button>
          ) : (
            <button onClick={handleResetTournament} className="w-full bg-red-800 text-white font-bold py-3 rounded-lg">Confirm Delete Everything</button>
          )}
        </div>
      )}
    </div>
  );
}
