import { useState, useEffect, useCallback } from 'react';
import { supabase, TournamentSettings, Team } from './lib/supabase';
import NameEntry from './components/NameEntry';
import Bracket from './components/Bracket';
import OverlapBracket from './components/OverlapBracket';
import Leaderboard from './components/Leaderboard';
import Payments from './components/Payments';
import AdminSettings from './components/AdminSettings';
import CountdownTimer from './components/CountdownTimer';
import { Trophy, BarChart3, DollarSign, Settings, User, PlusCircle, ArrowDown, Layers, ShieldAlert } from 'lucide-react';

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

export default function App() {
  const [baseUserName, setBaseUserName] = useState<string | null>(null);
  const [userEntries, setUserEntries] = useState<string[]>([]);
  const [isReturningUser, setIsReturningUser] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState('bracket');
  const [settings, setSettings] = useState<TournamentSettings | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [teams, setTeams] = useState<Team[]>([]);
  const [seedMap, setSeedMap] = useState<Record<number, string>>({
    1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '', 8: '', 9: '', 10: '', 11: '', 12: ''
  });
  const [saveMsg, setSaveMsg] = useState('');

  useEffect(() => {
    loadSettingsAndTeams();
  }, []);

  const loadSettingsAndTeams = async () => {
    const [settingsRes, teamsRes] = await Promise.all([
      supabase.from('tournament_settings').select('*').limit(1).maybeSingle(),
      supabase.from('teams').select('*')
    ]);

    if (settingsRes.data) {
      setSettings(settingsRes.data);
      setIsLocked(new Date(settingsRes.data.deadline) <= new Date());
    }

    if (teamsRes.data) {
      setTeams(teamsRes.data);
      const map: Record<number, string> = { 1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '', 8: '', 9: '', 10: '', 11: '', 12: '' };
      teamsRes.data.forEach(t => {
        const s = t.seed || t.rank;
        if (s && s >= 1 && s <= 12) map[s] = t.name;
      });
      setSeedMap(map);
    }
  };

  const handleSavePlayoffSeeds = async () => {
    try {
      await supabase.from('teams').delete().neq('id', '00000000-0000-0000-0000-000000000000');

      const rows = [];
      for (let i = 1; i <= 12; i++) {
        if (seedMap[i]) rows.push({ name: seedMap[i], seed: i, rank: i });
      }

      if (rows.length === 0) {
        setSaveMsg('Please select at least one team.');
        return;
      }

      const { error } = await supabase.from('teams').insert(rows);
      if (error) throw error;

      setSaveMsg('Playoff seeds saved successfully!');
      loadSettingsAndTeams();
    } catch (e: any) {
      setSaveMsg('Error saving: ' + e.message);
    }
  };

  const handleGenerateBracket = async () => {
    try {
      const { data: dbTeams } = await supabase.from('teams').select('*').order('seed');
      if (!dbTeams || dbTeams.length < 12) {
        setSaveMsg('Error: You must save all 12 seeds first.');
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

      setSaveMsg('11-Game CFP Bracket Generated Successfully!');
    } catch (e: any) {
      setSaveMsg('Error generating bracket: ' + e.message);
    }
  };

  const handleExpire = useCallback(() => {
    if (settings && new Date(settings.deadline) <= new Date()) {
      setIsLocked(true);
    }
  }, [settings]);

  const loadUserEntriesFromDb = async (cleanBase: string) => {
    try {
      const entry1 = cleanBase;
      const entry2 = `${cleanBase} 2`;

      const { data: userRecords } = await supabase
        .from('users')
        .select('display_name')
        .in('display_name', [entry1, entry2]);

      const foundNames = (userRecords || []).map((u) => u.display_name);

      const entries = [entry1];
      if (foundNames.includes(entry2)) entries.push(entry2);

      setUserEntries(entries);
      localStorage.setItem('cfb_bracket_base_user', cleanBase);
      localStorage.setItem('cfb_bracket_user_entries', JSON.stringify(entries));
    } catch (err) {
      setUserEntries([cleanBase]);
    }
  };

  const handleNameSubmit = async (selectedName: string, isNew: boolean = false, isAdminLogin: boolean = false) => {
    const cleanBase = selectedName.replace(/\s+(1|2)$/, '').trim();
    setBaseUserName(cleanBase);
    setIsReturningUser(!isNew);
    setIsAdmin(isAdminLogin);

    localStorage.setItem('cfb_bracket_is_admin', String(isAdminLogin));
    
    if (isAdminLogin) {
      try {
        const { data: existingAdmin } = await supabase
          .from('users')
          .select('id')
          .eq('display_name', cleanBase)
          .maybeSingle();

        if (!existingAdmin?.id) {
          await supabase.from('users').insert({ display_name: cleanBase, is_admin: true, bracket_submitted: false });
          await supabase.from('payments').insert({ user_name: cleanBase, amount: 5.0, paid: true });
        }
      } catch (err) {}
    }

    await loadUserEntriesFromDb(cleanBase);
  };

  const handleAddSecondBracket = async () => {
    if (!baseUserName) return;
    if (isLocked && !isAdmin) return;

    try {
      const cleanBase = baseUserName.replace(/\s+(1|2)$/, '').trim();
      const entry1 = cleanBase;
      const entry2 = `${cleanBase} 2`;

      const { data: existing2 } = await supabase
        .from('users')
        .select('id')
        .eq('display_name', entry2)
        .maybeSingle();

      if (!existing2?.id) {
        await supabase.from('users').insert({ display_name: entry2, is_admin: false, bracket_submitted: false });
        await supabase.from('payments').insert({ user_name: entry2, amount: 5.0, paid: false });
      }

      const updated = [entry1, entry2];
      setUserEntries(updated);
      localStorage.setItem('cfb_bracket_user_entries', JSON.stringify(updated));
    } catch (err) {}
  };

  const handleLogout = () => {
    setBaseUserName(null);
    setUserEntries([]);
    setIsAdmin(false);
    localStorage.removeItem('cfb_bracket_base_user');
    localStorage.removeItem('cfb_bracket_user_entries');
    localStorage.removeItem('cfb_bracket_is_admin');
  };

  if (!baseUserName || userEntries.length === 0) {
    return <NameEntry onNameSubmit={handleNameSubmit} isLocked={isLocked} />;
  }

  const currentYear = settings?.banner_year || new Date().getFullYear();
  const hasMultipleEntries = userEntries.length >= 2;
  const needsTeamsSetup = isAdmin && teams.length === 0;

  return (
    <div className="min-h-screen bg-[#070d1e] text-white flex flex-col font-sans print:bg-white print:text-black">
      
      {/* HEADER */}
      <header className="relative bg-[#0a1128] text-white shadow-xl overflow-hidden border-b-4 border-amber-500 print:hidden">
        <div className="relative max-w-7xl mx-auto px-4 py-4 sm:py-5">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6">
            
            <div className="flex-shrink-0 bg-slate-900 rounded-xl shadow-lg p-2.5 border-2 border-amber-400 flex items-center justify-center h-20 sm:h-24 px-4 text-center">
              <span className="text-3xl sm:text-4xl">🏈</span>
            </div>

            <div className="flex-1 flex flex-col items-center text-center justify-center px-2">
              <div className="text-amber-400 font-extrabold tracking-[0.25em] text-xs sm:text-sm uppercase drop-shadow-sm font-['Barlow_Condensed'] mb-0.5">
                {currentYear} OFFICIAL 12-TEAM TOURNAMENT
              </div>
              <div className="flex flex-col leading-[0.92] tracking-tight font-['Bebas_Neue']">
                <span className="text-2xl sm:text-3xl md:text-4xl text-white uppercase drop-shadow-md">
                  COLLEGE FOOTBALL PLAYOFF
                </span>
                <span className="text-3xl sm:text-4xl md:text-5xl text-amber-400 uppercase tracking-normal drop-shadow-lg mt-0.5">
                  BRACKET CHALLENGE
                </span>
              </div>
              <div className="mt-2.5 inline-flex items-center px-4 py-1 rounded-full bg-white/10 border border-white/20 backdrop-blur-sm text-base sm:text-lg font-bold text-slate-100 shadow-inner">
                {isReturningUser ? 'Welcome Back,' : 'Welcome,'}&nbsp;
                <span className="font-black text-amber-400">{baseUserName}</span>!
              </div>
            </div>

            <div className="flex-shrink-0 flex items-center justify-center">
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 border border-white/30 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-bold backdrop-blur-sm transition-all shadow hover:shadow-md active:scale-95 whitespace-nowrap font-['Barlow_Condensed'] uppercase tracking-wider"
              >
                <User className="w-4 h-4 text-amber-400" />
                Switch User
              </button>
            </div>

          </div>

          {settings && (
            <div className="mt-3.5 flex items-center justify-center gap-2.5 flex-wrap">
              <span className="text-xs sm:text-sm font-extrabold text-amber-300 tracking-wider uppercase drop-shadow-sm font-['Barlow_Condensed']">
                (countdown until brackets are locked)
              </span>
              <div className="backdrop-blur-md bg-black/40 border border-white/20 px-3.5 py-1 rounded-2xl shadow-inner inline-block">
                <CountdownTimer deadline={settings.deadline} onExpire={handleExpire} />
              </div>
            </div>
          )}
        </div>
      </header>

      {/* NAVIGATION TABS */}
      <nav className="bg-white shadow-md border-b border-gray-200 sticky top-0 z-30 font-['Barlow_Condensed'] print:hidden">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex space-x-1 overflow-x-auto">
            <button
              onClick={() => setActiveTab('bracket')}
              className={`flex items-center gap-2 px-5 py-3 font-bold text-base uppercase tracking-wider transition-all border-b-2 whitespace-nowrap ${
                activeTab === 'bracket' ? 'border-amber-600 text-amber-700 bg-amber-50/60' : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <Trophy className="w-4 h-4 text-amber-600" />
              My Bracket{userEntries.length > 1 ? 's' : ''} ({userEntries.length})
            </button>

            <button
              onClick={() => setActiveTab('leaderboard')}
              className={`flex items-center gap-2 px-5 py-3 font-bold text-base uppercase tracking-wider transition-all border-b-2 whitespace-nowrap ${
                activeTab === 'leaderboard' ? 'border-blue-700 text-[#0038b8] bg-blue-50/50' : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-blue-600" />
              Leaderboard
            </button>

            <button
              onClick={() => setActiveTab('payments')}
              className={`flex items-center gap-2 px-5 py-3 font-bold text-base uppercase tracking-wider transition-all border-b-2 whitespace-nowrap ${
                activeTab === 'payments' ? 'border-blue-700 text-[#0038b8] bg-blue-50/50' : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <DollarSign className="w-4 h-4 text-green-600" />
              Payments
            </button>

            {isAdmin && (
              <button
                onClick={() => setActiveTab('settings')}
                className={`flex items-center gap-2 px-5 py-3 font-bold text-base uppercase tracking-wider transition-all border-b-2 whitespace-nowrap ${
                  activeTab === 'settings' ? 'border-blue-700 text-[#0038b8] bg-blue-50/50' : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <Settings className="w-4 h-4 text-gray-700" />
                Settings
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* ADMIN SETUP BANNER IF TEAMS ARE MISSING */}
      {needsTeamsSetup && (
        <div className="bg-amber-500 text-slate-950 p-4 shadow-md font-sans">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 font-black">
              <ShieldAlert className="w-6 h-6 flex-shrink-0" />
              <span>Admin Action Required: Please assign your 12 Playoff Seeds below before players make picks!</span>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <main className="max-w-7xl mx-auto py-6 px-4 flex-1 w-full text-slate-900 print:p-0 print:m-0 print:max-w-none">
        {/* QUICK ADMIN SEED SELECTOR BLOCK (Visible on bracket tab if admin) */}
        {isAdmin && (activeTab === 'bracket' || needsTeamsSetup) && (
          <div className="bg-white rounded-2xl shadow-xl p-6 mb-8 border-2 border-amber-500 text-gray-900">
            <h3 className="text-lg font-black uppercase text-slate-900 mb-2 flex items-center gap-2">
              <span className="text-amber-500">⚙️</span> Admin Panel: Set 12 Playoff Seeds
            </h3>
            <p className="text-xs text-gray-600 mb-4">Select the FBS team for each seed. Once chosen, click "Save Playoff Seeds" and then "Generate 11-Game Bracket".</p>
            
            {saveMsg && (
              <div className={`mb-4 p-3 rounded-lg text-xs font-bold ${saveMsg.includes('Error') ? 'bg-red-100 text-red-900' : 'bg-green-100 text-green-900'}`}>
                {saveMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((s) => (
                <div key={s} className="flex items-center gap-2 bg-gray-50 p-2.5 rounded-xl border">
                  <span className="w-16 font-black text-amber-700 text-xs">Seed #{s}</span>
                  <select
                    value={seedMap[s] || ''}
                    onChange={(e) => setSeedMap({ ...seedMap, [s]: e.target.value })}
                    className="flex-1 px-3 py-1.5 border-2 rounded-lg font-bold text-xs text-gray-900 bg-white"
                  >
                    <option value="">-- Choose Team --</option>
                    {ALL_FBS_TEAMS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleSavePlayoffSeeds}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-xl text-sm shadow uppercase tracking-wider"
              >
                Save Playoff Seeds
              </button>
              <button
                onClick={handleGenerateBracket}
                className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black py-2.5 rounded-xl text-sm shadow uppercase tracking-wider"
              >
                Generate 11-Game Bracket
              </button>
            </div>
          </div>
        )}

        {activeTab === 'bracket' && (
          <div className="space-y-12 print:space-y-0">
            {hasMultipleEntries && (
              <div className="bg-[#0b1b3d] border border-blue-900/80 rounded-xl p-3 flex items-center justify-between gap-3 text-white print:hidden">
                <span className="text-xs sm:text-sm font-bold text-amber-300 uppercase tracking-wider">
                  You have 2 Bracket Entries:
                </span>
                <div className="flex gap-2 flex-wrap">
                  {userEntries.map((entry, idx) => (
                    <a
                      key={entry}
                      href={`#bracket-${entry.replace(/\s+/g, '-')}`}
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-bold transition-colors flex items-center gap-1"
                    >
                      <ArrowDown className="w-3 h-3" /> Jump to Bracket #{idx + 1}
                    </a>
                  ))}
                  <a
                    href="#overlap-bracket"
                    className="px-3 py-1 bg-amber-500 hover:bg-amber-600 rounded-lg text-xs font-black transition-colors flex items-center gap-1 text-slate-950 shadow"
                  >
                    <Layers className="w-3 h-3" /> Jump to Overlap Bracket
                  </a>
                </div>
              </div>
            )}

            {userEntries.map((entryName, idx) => (
              <Bracket
                key={entryName}
                isLocked={isLocked}
                isAdmin={isAdmin}
                userName={entryName}
                bannerYear={settings?.banner_year || new Date().getFullYear().toString()}
                entryNumber={idx + 1}
                totalEntries={userEntries.length}
                primaryUserName={userEntries[0]}
              />
            ))}

            {hasMultipleEntries && (
              <OverlapBracket
                entry1={userEntries[0]}
                entry2={userEntries[1]}
                bannerYear={settings?.banner_year || new Date().getFullYear().toString()}
              />
            )}

            {!hasMultipleEntries && (!isLocked || isAdmin) && (
              <div className="text-center p-6 bg-[#0b1b3d] border-2 border-dashed border-amber-400/60 rounded-2xl print:hidden">
                <h3 className="text-lg font-bold text-white mb-1">Want to enter a second bracket?</h3>
                <p className="text-xs text-blue-200 mb-4">You can enter up to 2 brackets ($5.00 each) before kickoff.</p>
                <button
                  onClick={handleAddSecondBracket}
                  className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-sm uppercase tracking-wider rounded-xl transition-all shadow-lg inline-flex items-center gap-2"
                >
                  <PlusCircle className="w-4 h-4" /> Add 2nd Bracket
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'leaderboard' && <Leaderboard />}
        {activeTab === 'payments' && <Payments isAdmin={isAdmin} />}
        {activeTab === 'settings' && <AdminSettings isAdmin={isAdmin} />}
      </main>

      {/* FOOTER */}
      <footer className="bg-slate-950 text-white py-5 border-t border-slate-800 mt-auto font-['Barlow_Condensed'] print:hidden">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-slate-400 text-sm sm:text-base uppercase tracking-wider">
            College Football Playoff {settings?.banner_year || new Date().getFullYear()} | Entry Fee: $5.00 per bracket | Maximum 2 entries per player
          </p>
        </div>
      </footer>
    </div>
  );
}
