import { useState, useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { supabase, syncLiveCfpGames, LiveGameInfo, TournamentSettings, Team, Game } from '../lib/supabase';

interface AdminSettingsProps {
  isAdmin: boolean;
  onEditPlayer?: (playerName: string) => void;
}

const ALL_FBS_TEAMS = [
  'Air Force', 'Akron', 'Alabama', 'Appalachian State', 'Arizona', 'Arizona State', 'Arkansas', 'Arkansas State',
  'Army', 'Auburn', 'Ball State', 'Baylor', 'Boise State', 'Boston College', 'Bowling Green', 'Buffalo',
  'BYU', 'California', 'Central Michigan', 'Charlotte', 'Cincinnati', 'Clemson', 'Coastal Carolina', 'Colorado',
  'Colorado State', 'Delaware', 'Duke', 'East Carolina', 'Eastern Michigan', 'FIU', 'Florida', 'Florida Atlantic',
  'Florida State', 'Fresno State', 'Georgia', 'Georgia Southern', 'Georgia State', 'Georgia Tech', 'Hawaii', 'Houston',
  'Illinois', 'Indiana', 'Iowa', 'Iowa State', 'Jacksonville State', 'James Madison', 'Kansas', 'Kansas State',
  'Kennesaw State', 'Kent State', 'Kentucky', 'Liberty', 'Louisiana', 'Louisiana Tech', 'Louisville', 'LSU',
  'Marshall', 'Maryland', 'Memphis', 'Miami (FL)', 'Miami (OH)', 'Michigan', 'Michigan State', 'Middle Tennessee',
  'Minnesota', 'Mississippi State', 'Missouri', 'Missouri State', 'Navy', 'NC State', 'Nebraska', 'Nevada',
  'New Mexico', 'New Mexico State', 'North Carolina', 'North Texas', 'Northern Illinois', 'Northwestern', 'Notre Dame',
  'Ohio', 'Ohio State', 'Oklahoma', 'Oklahoma State', 'Old Dominion', 'Ole Miss', 'Oregon', 'Oregon State',
  'Penn State', 'Pittsburgh', 'Purdue', 'Rice', 'Rutgers', 'Sam Houston', 'San Diego State', 'San Jose State',
  'SMU', 'South Alabama', 'South Carolina', 'South Florida', 'Southern Miss', 'Stanford', 'Syracuse', 'TCU',
  'Temple', 'Tennessee', 'Texas', 'Texas A&M', 'Texas State', 'Texas Tech', 'Toledo', 'Troy',
  'Tulane', 'Tulsa', 'UAB', 'UCF', 'UCLA', 'UConn', 'UL Monroe', 'UMass',
  'UNLV', 'USC', 'Utah', 'Utah State', 'UTEP', 'UTSA', 'Vanderbilt', 'Virginia',
  'Virginia Tech', 'Wake Forest', 'Washington', 'Washington State', 'West Virginia', 'Western Kentucky',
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

function SearchableTeamDropdown({
  value,
  onChange,
  placeholder = '-- Choose FBS Team --',
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const query = search.trim().toLowerCase();
  const filteredTeams = query
    ? [
        ...ALL_FBS_TEAMS.filter((t) => t.toLowerCase().startsWith(query)),
        ...ALL_FBS_TEAMS.filter((t) => !t.toLowerCase().startsWith(query) && t.toLowerCase().includes(query)),
      ]
    : ALL_FBS_TEAMS;

  return (
    <div ref={containerRef} className="relative flex-1">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setSearch('');
        }}
        className="w-full flex items-center justify-between px-4 py-2 border-2 border-gray-300 rounded-lg font-bold text-sm bg-white text-left hover:border-amber-500 focus:outline-none focus:border-amber-500 cursor-pointer"
      >
        <span className={value ? 'text-gray-900' : 'text-gray-400 font-normal'}>
          {value || placeholder}
        </span>
        <span className="text-gray-500 ml-2 text-xs">▼</span>
      </button>

      {open && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border-2 border-amber-400 rounded-xl shadow-2xl overflow-hidden">
          <div className="p-2 border-b bg-gray-50">
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredTeams.length > 0) {
                  e.preventDefault();
                  onChange(filteredTeams[0]);
                  setOpen(false);
                  setSearch('');
                } else if (e.key === 'Escape') {
                  setOpen(false);
                }
              }}
              placeholder="Type team name to filter..."
              className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-gray-100">
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                  setSearch('');
                }}
                className="w-full text-left px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer"
              >
                ✕ Clear selection
              </button>
            )}
            {filteredTeams.length > 0 ? (
              filteredTeams.map((team) => (
                <button
                  key={team}
                  type="button"
                  onClick={() => {
                    onChange(team);
                    setOpen(false);
                    setSearch('');
                  }}
                  className={`w-full text-left px-4 py-2 text-sm font-bold transition-colors cursor-pointer ${
                    value === team
                      ? 'bg-amber-100 text-amber-900'
                      : 'text-gray-800 hover:bg-amber-50'
                  }`}
                >
                  {team}
                </button>
              ))
            ) : (
              <div className="px-4 py-3 text-xs text-gray-500 text-center">
                No FBS team matching "{search}"
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminSettings({ isAdmin, onEditPlayer }: AdminSettingsProps) {
  const [settings, setSettings] = useState<TournamentSettings | null>(null);
  const [bannerYear, setBannerYear] = useState('');
  const [deadline, setDeadline] = useState('');
  const [teams, setTeams] = useState<Team[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [liveGames, setLiveGames] = useState<LiveGameInfo[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'settings' | 'teams' | 'games' | 'players' | 'reset'>('players');

  const [seedNames, setSeedNames] = useState<Record<number, string>>({
    1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '', 8: '', 9: '', 10: '', 11: '', 12: ''
  });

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
        setDeadline(new Date(settingsRes.data.deadline).toISOString().slice(0, 16));
        setTiebreakerScore(settingsRes.data.tiebreaker_score ?? '');
      }

      const loadedTeams = teamsRes.data || [];
      setTeams(loadedTeams);

      const map: Record<number, string> = { 1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '', 8: '', 9: '', 10: '', 11: '', 12: '' };
      loadedTeams.forEach((t) => {
        const s = t.seed || t.rank;
        if (s && s >= 1 && s <= 12) {
          map[s] = t.name;
        }
      });
      setSeedNames(map);

      const uniqueGameMap = new Map<string, Game>();
      (gamesRes.data || []).forEach((g) => uniqueGameMap.set(`${g.round}-${g.game_number}`, g));
      setGames(Array.from(uniqueGameMap.values()));

      setPlayers(playersRes.data || []);
    } catch {
      setMessage('Error loading data');
    } finally {
      setLoading(false);
    }
  };

  const handleSyncLive = async () => {
    setSyncing(true);
    try {
      const { liveGames: latest, updatedCount } = await syncLiveCfpGames({ forceSync: true });
      setLiveGames(latest);
      if (updatedCount > 0) {
        setMessage(`Live sync complete! Updated ${updatedCount} bracket slot(s) from ESPN.`);
        await loadData();
      } else if (latest.length > 0) {
        setMessage(`Checked ESPN: ${latest.length} matching CFP game(s) found (no newly completed winners yet).`);
      } else {
        setMessage('Checked ESPN: No matching live/postseason CFP games found right now.');
      }
    } catch {
      setMessage('Error syncing with ESPN');
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!isAdmin || !settings) return;
    try {
      await supabase
        .from('tournament_settings')
        .update({ banner_year: bannerYear, deadline: new Date(deadline).toISOString() })
        .eq('id', settings.id);
      setMessage('Settings saved successfully!');
      loadData();
    } catch {
      setMessage('Error saving settings');
    }
  };

  const handleSaveSeeds = async () => {
    try {
      await supabase.from('teams').delete().neq('id', '00000000-0000-0000-0000-000000000000');

      const rows = [];
      for (let i = 1; i <= 12; i++) {
        const teamName = seedNames[i]?.trim();
        if (teamName) {
          rows.push({ name: teamName, seed: i, rank: i });
        }
      }

      if (rows.length === 0) {
        setMessage('Error: Please select at least one team.');
        return;
      }

      const { error } = await supabase.from('teams').insert(rows);
      if (error) throw error;

      setMessage('Playoff seeds saved successfully!');
      loadData();
    } catch (e: any) {
      setMessage('Error: ' + e.message);
    }
  };

  const handleGenerate = async () => {
    try {
      const { data: dbTeams } = await supabase.from('teams').select('*').order('seed');
      if (!dbTeams || dbTeams.length < 12) {
        setMessage(`Error: You must select and save all 12 seeds first (currently saved: ${dbTeams?.length || 0}/12).`);
        return;
      }

      await supabase.from('games').delete().neq('id', '00000000-0000-0000-0000-000000000000');

      const mapId: Record<number, string> = {};
      dbTeams.forEach((t) => {
        if (t.seed) mapId[t.seed] = t.id;
      });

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

  const handleSaveWinner = async (game: Game) => {
    try {
      const newWinnerId = editingWinner || null;
      await supabase.from('games').update({ winner_id: newWinnerId }).eq('id', game.id);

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
      loadData();
    } catch {
      setMessage('Error saving winner');
    }
  };

  const handleToggleSubmitted = async (playerId: string, playerName: string, currentStatus: boolean) => {
    try {
      await supabase.from('users').update({ bracket_submitted: !currentStatus }).eq('id', playerId);
      setMessage(`"${playerName}" marked as ${!currentStatus ? 'Submitted' : 'Not Submitted'}.`);
      loadData();
    } catch {
      setMessage('Error updating submission status.');
    }
  };

  const handleDeletePlayer = async (playerId: string, playerName: string) => {
    if (!confirm(`Delete ${playerName}?`)) return;
    try {
      await supabase.from('picks').delete().eq('user_name', playerName);
      await supabase.from('payments').delete().eq('user_name', playerName);
      await supabase.from('users').delete().eq('id', playerId);
      setMessage(`Player "${playerName}" deleted.`);
      loadData();
    } catch {
      setMessage('Error deleting player.');
    }
  };

  const handleResetTournament = async () => {
    try {
      await supabase.from('picks').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('payments').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('users').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('games').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      await supabase.from('teams').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      if (settings) {
        await supabase.from('tournament_settings').update({ tiebreaker_score: null }).eq('id', settings.id);
      }
      setTiebreakerScore('');
      setLiveGames([]);
      setMessage('Tournament reset complete. All teams, games, picks, and players cleared.');
      setConfirmReset(false);
      loadData();
    } catch {
      setMessage('Error resetting tournament');
    }
  };

  if (!isAdmin) return <div className="p-6 text-center font-bold">Access Denied</div>;
  if (loading) return <div className="p-6 text-center font-bold text-white">Loading...</div>;

  const visiblePlayers = players.filter(
    (p) => p.display_name && !p.display_name.trim().toLowerCase().endsWith('_auth')
  );

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto font-sans text-gray-900">
      <div className="flex gap-2 mb-6 flex-wrap">
        <button onClick={() => setActiveTab('players')} className={`px-5 py-2 rounded-lg font-bold text-sm cursor-pointer ${activeTab === 'players' ? 'bg-amber-500 text-slate-950 shadow' : 'bg-gray-200'}`}>Players</button>
        <button onClick={() => setActiveTab('games')} className={`px-5 py-2 rounded-lg font-bold text-sm cursor-pointer ${activeTab === 'games' ? 'bg-amber-500 text-slate-950 shadow' : 'bg-gray-200'}`}>Manage Games</button>
        <button onClick={() => setActiveTab('teams')} className={`px-5 py-2 rounded-lg font-bold text-sm cursor-pointer ${activeTab === 'teams' ? 'bg-amber-500 text-slate-950 shadow' : 'bg-gray-200'}`}>Teams / Seeds</button>
        <button onClick={() => setActiveTab('settings')} className={`px-5 py-2 rounded-lg font-bold text-sm cursor-pointer ${activeTab === 'settings' ? 'bg-amber-500 text-slate-950 shadow' : 'bg-gray-200'}`}>Settings</button>
        <button onClick={() => setActiveTab('reset')} className={`px-5 py-2 rounded-lg font-bold text-sm cursor-pointer ${activeTab === 'reset' ? 'bg-red-600 text-white shadow' : 'bg-gray-200'}`}>Reset</button>
      </div>

      {message && (
        <div className={`mb-6 p-4 rounded-lg font-semibold border ${message.includes('Error') ? 'bg-red-50 text-red-800 border-red-200' : 'bg-blue-50 text-blue-900 border-blue-200'}`}>
          {message}
        </div>
      )}

      {activeTab === 'teams' && (
        <div className="bg-white rounded-xl shadow-md p-6">
          <div className="flex gap-3 mb-6 flex-wrap">
            <button onClick={handleSaveSeeds} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl shadow cursor-pointer">Save Playoff Seeds (1-12)</button>
            <button onClick={handleGenerate} className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black py-3 px-4 rounded-xl shadow cursor-pointer">Generate 11-Game Bracket</button>
          </div>
          <p className="text-xs text-gray-500 mb-4 font-semibold">
            Click any dropdown box for Seeds #1 through #12, type the beginning letters of the school name, and click or press Enter to select it. Then click "Save Playoff Seeds (1-12)" followed by "Generate 11-Game Bracket".
          </p>

          <div className="space-y-3">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((s) => (
              <div key={s} className="flex items-center gap-4 bg-gray-50 p-3 rounded-xl border">
                <span className="w-24 font-black text-amber-700 text-sm flex-shrink-0">Seed #{s}</span>
                <SearchableTeamDropdown
                  value={seedNames[s] || ''}
                  onChange={(val) => setSeedNames({ ...seedNames, [s]: val })}
                  placeholder={`-- Select Team for Seed #${s} --`}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'games' && (
        <div className="bg-white rounded-xl shadow-md p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
            <h2 className="font-black text-lg">Game Results & Advancement</h2>
            <button
              onClick={handleSyncLive}
              disabled={syncing}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs uppercase tracking-wider rounded-lg shadow cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing ESPN...' : 'Sync Live Scores from ESPN'}
            </button>
          </div>
          {games.length === 0 && (
            <p className="text-sm text-gray-500">No games generated yet. Save all 12 seeds in "Teams / Seeds" and click "Generate 11-Game Bracket".</p>
          )}
          {games.map((g) => {
            const t1 = teams.find((t) => t.id === g.team1_id);
            const t2 = teams.find((t) => t.id === g.team2_id);
            const winner = teams.find((t) => t.id === g.winner_id);
            const live = liveGames.find((lg) => lg.gameId === g.id);

            return (
              <div key={g.id} className="border-2 rounded-lg p-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-xs text-amber-700 uppercase tracking-wide">
                        {g.round === 4 ? 'National Championship' : g.round === 3 ? `Semifinal ${g.game_number}` : g.round === 2 ? `Quarterfinal (Bowl) ${g.game_number}` : `First Round ${g.game_number}`}
                      </span>
                      {live && (
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${live.state === 'in' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'}`}>
                          {live.statusText}: {live.score1} - {live.score2}
                        </span>
                      )}
                    </div>
                    <div className="font-black text-sm sm:text-base text-gray-900 mt-0.5">
                      {t1?.name || 'TBD'} vs {t2?.name || 'TBD'}
                    </div>
                    {winner && <div className="text-xs font-bold text-green-700 mt-1">🏆 Winner: {winner.name}</div>}
                    {g.round === 4 && tiebreakerScore !== '' && (
                      <div className="text-xs font-bold text-blue-700 mt-1">🎯 Tiebreaker Actual Score: {tiebreakerScore} pts</div>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      if (editingGameId === g.id) {
                        setEditingGameId(null);
                      } else {
                        setEditingGameId(g.id);
                        setEditingWinner(g.winner_id || '');
                      }
                    }}
                    className="px-4 py-1.5 bg-blue-100 hover:bg-blue-200 text-blue-900 rounded-lg text-xs font-black transition-colors cursor-pointer"
                  >
                    {editingGameId === g.id ? 'Cancel' : 'Edit Winner'}
                  </button>
                </div>

                {editingGameId === g.id && (
                  <div className="mt-3 pt-3 border-t space-y-3">
                    <div className="flex gap-2">
                      <select
                        value={editingWinner}
                        onChange={(e) => setEditingWinner(e.target.value)}
                        className="flex-1 border-2 p-2 rounded-lg font-bold bg-white"
                      >
                        <option value="">TBD (Clear Winner)</option>
                        {t1 && <option value={t1.id}>{t1.name}</option>}
                        {t2 && <option value={t2.id}>{t2.name}</option>}
                      </select>
                      <button
                        onClick={() => handleSaveWinner(g)}
                        className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-bold cursor-pointer"
                      >
                        Save
                      </button>
                    </div>

                    {g.round === 4 && (
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                          Championship Final Combined Score (Tiebreaker):
                        </label>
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
                )}
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="bg-white rounded-xl shadow-md p-6 space-y-4">
          <div><label className="block text-xs font-bold uppercase mb-1">Year</label><input type="text" value={bannerYear} onChange={(e) => setBannerYear(e.target.value)} className="w-full px-4 py-2 border-2 rounded-lg font-bold" /></div>
          <div><label className="block text-xs font-bold uppercase mb-1">Deadline</label><input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full px-4 py-2 border-2 rounded-lg font-bold" /></div>
          <button onClick={handleSaveSettings} className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black px-6 py-2.5 rounded-xl text-sm shadow cursor-pointer">Save Settings</button>
        </div>
      )}

      {activeTab === 'players' && (
        <div className="bg-white rounded-xl shadow-md p-6 space-y-3">
          <h2 className="font-black text-lg mb-2">Registered Players ({visiblePlayers.length})</h2>
          {visiblePlayers.map((p) => (
            <div key={p.id} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 p-3 border rounded-xl">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold">{p.display_name}</span>
                {p.bracket_submitted ? (
                  <span className="text-[11px] font-bold bg-green-100 text-green-800 px-2 py-0.5 rounded-full">
                    ✓ Submitted
                  </span>
                ) : (
                  <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                    Not Submitted
                  </span>
                )}
                <span className="text-xs text-gray-500 font-semibold">
                  TB: {p.tiebreaker_score ?? 'None'}
                </span>
              </div>
              <div className="flex gap-2 flex-wrap">
                {onEditPlayer && (
                  <button
                    onClick={() => onEditPlayer(p.display_name)}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Edit Bracket
                  </button>
                )}
                <button
                  onClick={() => handleToggleSubmitted(p.id, p.display_name, !!p.bracket_submitted)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    p.bracket_submitted
                      ? 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                      : 'bg-green-100 hover:bg-green-200 text-green-800'
                  }`}
                >
                  {p.bracket_submitted ? 'Unsubmit' : 'Mark Submitted'}
                </button>
                <button
                  onClick={async () => {
                    await supabase.from('users').update({ password: null }).eq('display_name', p.display_name);
                    setMessage(`Password reset for "${p.display_name}".`);
                  }}
                  className="bg-amber-100 hover:bg-amber-200 text-amber-800 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Reset PW
                </button>
                <button onClick={() => handleDeletePlayer(p.id, p.display_name)} className="bg-red-100 hover:bg-red-200 text-red-800 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer">Delete Player</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'reset' && (
        <div className="bg-white rounded-xl shadow-md p-6 text-center space-y-4">
          <p className="text-sm font-semibold text-red-600">Warning: Resetting clears all tournament picks, payments, teams, games, and players.</p>
          {!confirmReset ? (
            <button onClick={() => setConfirmReset(true)} className="bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl shadow cursor-pointer">Reset All Data</button>
          ) : (
            <button onClick={handleResetTournament} className="bg-red-800 hover:bg-red-900 text-white font-black px-6 py-3 rounded-xl shadow cursor-pointer">Confirm Complete Data Wipe</button>
          )}
        </div>
      )}
    </div>
  );
}
