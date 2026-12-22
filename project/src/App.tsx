import { useState, useEffect, useCallback } from 'react';
import { supabase, TournamentSettings } from './lib/supabase';
import NameEntry from './components/NameEntry';
import Bracket from './components/Bracket';
import OverlapBracket from './components/OverlapBracket';
import Leaderboard from './components/Leaderboard';
import Payments from './components/Payments';
import AdminSettings from './components/AdminSettings';
import CountdownTimer from './components/CountdownTimer';
import { Trophy, BarChart3, DollarSign, Settings, User, PlusCircle, ArrowDown, Layers, ArrowLeft } from 'lucide-react';

export default function App() {
  const [baseUserName, setBaseUserName] = useState<string | null>(null);
  const [userEntries, setUserEntries] = useState<string[]>([]);
  const [isReturningUser, setIsReturningUser] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState('bracket');
  const [settings, setSettings] = useState<TournamentSettings | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  // Admin override state for editing any player's bracket
  const [adminViewingName, setAdminViewingName] = useState<string | null>(null);
  const [adminViewingEntries, setAdminViewingEntries] = useState<string[]>([]);

  useEffect(() => {
    if (isLocked) {
      setActiveTab('leaderboard');
    }
  }, [isLocked]);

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
      if (foundNames.includes(entry2)) {
        entries.push(entry2);
      }

      setUserEntries(entries);
      localStorage.setItem('cfb_bracket_base_user', cleanBase);
      localStorage.setItem('cfb_bracket_user_entries', JSON.stringify(entries));
    } catch {
      setUserEntries([cleanBase]);
    }
  };

  useEffect(() => {
    loadSettings();

    const channel = supabase
      .channel('tournament_settings_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tournament_settings' },
        () => {
          loadSettings();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const loadSettings = async () => {
    const { data, error } = await supabase
      .from('tournament_settings')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) return;

    if (data) {
      setSettings(data);
      setIsLocked(new Date(data.deadline) <= new Date());
    }
  };

  const handleExpire = useCallback(() => {
    if (settings && new Date(settings.deadline) <= new Date()) {
      setIsLocked(true);
    }
  }, [settings]);

  const handleNameSubmit = async (selectedName: string, isNew: boolean = false, isAdminLogin: boolean = false) => {
    const cleanBase = selectedName.replace(/\s+(1|2)$/, '').trim();
    setBaseUserName(cleanBase);
    setIsReturningUser(!isNew);
    setIsAdmin(isAdminLogin);
    setAdminViewingName(null);
    setAdminViewingEntries([]);

    localStorage.setItem('cfb_bracket_is_admin', String(isAdminLogin));

    if (isAdminLogin) {
      try {
        const { data: existingAdmin } = await supabase
          .from('users')
          .select('id')
          .eq('display_name', cleanBase)
          .maybeSingle();

        if (!existingAdmin?.id) {
          await supabase.from('users').insert({
            display_name: cleanBase,
            is_admin: true,
            bracket_submitted: false,
          });
        }

        const { data: existingPayment } = await supabase
          .from('payments')
          .select('id')
          .eq('user_name', cleanBase)
          .maybeSingle();

        if (!existingPayment?.id) {
          await supabase.from('payments').insert({
            user_name: cleanBase,
            amount: 5.0,
            paid: false,
          });
        }
      } catch {
        // Ignore
      }
    }

    await loadUserEntriesFromDb(cleanBase);
  };

  const handleAdminEditPlayer = async (playerName: string) => {
    if (!isAdmin) return;
    const cleanBase = playerName.replace(/\s+(1|2)$/, '').trim();
    try {
      const entry1 = cleanBase;
      const entry2 = `${cleanBase} 2`;
      const { data: userRecords } = await supabase
        .from('users')
        .select('display_name')
        .in('display_name', [entry1, entry2]);

      const foundNames = (userRecords || []).map((u) => u.display_name);
      const entries = foundNames.includes(entry1) ? [entry1] : [];
      if (foundNames.includes(entry2)) entries.push(entry2);
      if (entries.length === 0) entries.push(playerName.trim());

      setAdminViewingName(cleanBase);
      setAdminViewingEntries(entries);
      setActiveTab('bracket');
    } catch {
      setAdminViewingName(cleanBase);
      setAdminViewingEntries([playerName.trim()]);
      setActiveTab('bracket');
    }
  };

  const handleExitAdminEdit = () => {
    setAdminViewingName(null);
    setAdminViewingEntries([]);
    setActiveTab('settings');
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
        await supabase.from('users').insert({
          display_name: entry2,
          is_admin: false,
          bracket_submitted: false,
        });
      }

      const { data: existingPayment2 } = await supabase
        .from('payments')
        .select('id')
        .eq('user_name', entry2)
        .maybeSingle();

      if (!existingPayment2?.id) {
        await supabase.from('payments').insert({
          user_name: entry2,
          amount: 5.0,
          paid: false,
        });
      }

      const updated = [entry1, entry2];
      setUserEntries(updated);
      localStorage.setItem('cfb_bracket_user_entries', JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const handleLogout = () => {
    setBaseUserName(null);
    setUserEntries([]);
    setIsAdmin(false);
    setAdminViewingName(null);
    setAdminViewingEntries([]);
    localStorage.removeItem('cfb_bracket_base_user');
    localStorage.removeItem('cfb_bracket_user');
    localStorage.removeItem('cfb_bracket_user_entries');
    localStorage.removeItem('cfb_bracket_is_admin');
  };

  if (!baseUserName || userEntries.length === 0) {
    return <NameEntry onNameSubmit={handleNameSubmit} isLocked={isLocked} />;
  }

  const currentYear = settings?.banner_year || new Date().getFullYear();
  const isAdminEditingOther = Boolean(isAdmin && adminViewingName && adminViewingEntries.length > 0);
  const displayedEntries = isAdminEditingOther ? adminViewingEntries : userEntries;
  const hasMultipleEntries = displayedEntries.length >= 2;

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
              {isAdminEditingOther ? `Editing: ${adminViewingName}` : `My Bracket${userEntries.length > 1 ? 's' : ''} (${userEntries.length})`}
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

      {/* MAIN CONTENT AREA */}
      <main className="max-w-7xl mx-auto py-6 px-4 flex-1 w-full text-slate-900 print:p-0 print:m-0 print:max-w-none">
        {activeTab === 'bracket' && (
          <div className="space-y-12 print:space-y-0">
            {isAdminEditingOther && (
              <div className="bg-amber-500 text-slate-950 rounded-xl p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg border-2 border-amber-300 print:hidden">
                <div className="font-black text-sm uppercase tracking-wide">
                  🔧 Admin Edit Mode: Viewing &quot;{adminViewingName}&quot; (Deadlines bypassed—click Change Picks, edit tiebreaker, or Submit Bracket below)
                </div>
                <button
                  onClick={handleExitAdminEdit}
                  className="px-4 py-1.5 bg-slate-950 hover:bg-slate-800 text-amber-400 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer flex-shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin Players
                </button>
              </div>
            )}

            {hasMultipleEntries && (
              <div className="bg-[#0b1b3d] border border-blue-900/80 rounded-xl p-3 flex items-center justify-between gap-3 text-white print:hidden">
                <span className="text-xs sm:text-sm font-bold text-amber-300 uppercase tracking-wider">
                  {isAdminEditingOther ? `${adminViewingName} has 2 Bracket Entries:` : 'You have 2 Bracket Entries:'}
                </span>
                <div className="flex gap-2 flex-wrap">
                  {displayedEntries.map((entry, idx) => (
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

            {displayedEntries.map((entryName, idx) => (
              <Bracket
                key={entryName}
                isLocked={isLocked}
                isAdmin={isAdmin}
                userName={entryName}
                bannerYear={settings?.banner_year || new Date().getFullYear().toString()}
                entryNumber={idx + 1}
                totalEntries={displayedEntries.length}
                primaryUserName={displayedEntries[0]}
              />
            ))}

            {hasMultipleEntries && (
              <OverlapBracket
                entry1={displayedEntries[0]}
                entry2={displayedEntries[1]}
                bannerYear={settings?.banner_year || new Date().getFullYear().toString()}
              />
            )}

            {!isAdminEditingOther && !hasMultipleEntries && (!isLocked || isAdmin) && (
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
        {activeTab === 'settings' && <AdminSettings isAdmin={isAdmin} onEditPlayer={handleAdminEditPlayer} />}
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
