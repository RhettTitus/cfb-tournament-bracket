import React, { useState, useEffect } from 'react';
import { Trophy, ArrowRight, Layers, Users, Lock, Eye, EyeOff, ShieldCheck, UserCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface NameEntryProps {
  onNameSubmit: (name: string, isNewUser?: boolean, isAdminLogin?: boolean) => void;
  isLocked: boolean;
}

type Step = 'initial' | 'login' | 'create' | 'admin' | 'set-pw';

export default function NameEntry({ onNameSubmit, isLocked }: NameEntryProps) {
  const [step, setStep] = useState<Step>('initial');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [bracketCount, setBracketCount] = useState<1 | 2>(1);
  const [dbPassword, setDbPassword] = useState<string | null>(null);
  
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [allPlayers, setAllPlayers] = useState<string[]>([]);

  useEffect(() => {
    const fetchPlayers = async () => {
      try {
        const { data, error: fetchErr } = await supabase.from('users').select('display_name');
        if (fetchErr) throw fetchErr;

        if (data && Array.isArray(data)) {
          const baseNames = new Set<string>();
          data.forEach((u: any) => {
            if (u?.display_name && !u.display_name.endsWith('_AUTH')) {
              const base = u.display_name.replace(/\s+(1|2)$/, '').trim();
              baseNames.add(base);
            }
          });
          setAllPlayers(Array.from(baseNames).sort((a, b) => a.localeCompare(b)));
        }
      } catch (err) {
        console.warn('Could not load players list:', err);
      }
    };
    fetchPlayers();
  }, []);

  const filteredPlayers = allPlayers.filter((p) => p.toLowerCase().includes(name.toLowerCase()));

  const resetForm = () => {
    setStep('initial');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError('');
  };

  const handleInitialSubmit = async (e: React.FormEvent | string) => {
    if (typeof e !== 'string') e.preventDefault();
    const cleanName = (typeof e === 'string' ? e : name).trim();
    if (!cleanName) return;

    setName(cleanName);
    setPassword('');
    setConfirmPassword('');
    setError('');

    if (cleanName.toLowerCase() === 'scott') {
      setStep('admin');
      return;
    }

    setLoading(true);

    try {
      if (isLocked) {
        onNameSubmit(cleanName, false, false);
        return;
      }

      const possibleNames = [cleanName, `${cleanName} 1`, `${cleanName} 2`, `${cleanName}_AUTH`];
      
      const { data: users, error: queryErr } = await supabase
        .from('users')
        .select('*')
        .in('display_name', possibleNames);

      if (queryErr) throw queryErr;

      const validUsers = (users as any[] || []).filter(u => u?.display_name);

      if (validUsers.length === 0) {
        setStep('create');
        setLoading(false);
        return;
      }

      const authRecord = validUsers.find(u => u.display_name === `${cleanName}_AUTH`);
      const mainRecords = validUsers.filter(u => u.display_name !== `${cleanName}_AUTH`);
      
      const storedPw = authRecord?.password || authRecord?.email || mainRecords[0]?.password || mainRecords[0]?.email;
      const localPw = localStorage.getItem(`cfb_pw_${cleanName.toLowerCase()}`);
      const finalPw = localPw || storedPw;

      if (finalPw && finalPw.trim().length > 0) {
        setDbPassword(finalPw);
        setStep('login');
      } else {
        setStep('set-pw');
      }
    } catch (err) {
      console.error('Lookup error:', err);
      const localPw = localStorage.getItem(`cfb_pw_${cleanName.toLowerCase()}`);
      if (localPw) {
        setDbPassword(localPw);
        setStep('login');
      } else {
        setStep('create');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password === dbPassword) {
      onNameSubmit(name.trim(), false, false);
    } else {
      setError('Incorrect password. Please try again.');
    }
  };

  const handleCreateAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanPass = password.trim();
    if (cleanPass.length < 3) return setError('Please enter a password with at least 3 characters.');
    if (cleanPass !== confirmPassword.trim()) return setError('Passwords do not match. Please re-enter.');

    setLoading(true);
    const cleanName = name.trim();
    
    localStorage.setItem(`cfb_pw_${cleanName.toLowerCase()}`, cleanPass);

    const entriesToCreate = bracketCount === 1 ? [cleanName] : [cleanName, `${cleanName} 2`];

    try {
      for (const entryName of entriesToCreate) {
        let { error: insErr } = await supabase.from('users').insert({
          display_name: entryName,
          is_admin: false,
          bracket_submitted: false,
          password: cleanPass
        });

        if (insErr) {
          await supabase.from('users').insert({
            display_name: entryName,
            is_admin: false,
            bracket_submitted: false,
            email: cleanPass
          }).catch(() => {
            return supabase.from('users').insert({
              display_name: entryName,
              is_admin: false,
              bracket_submitted: false
            });
          });
        }

        await supabase.from('users').insert({
          display_name: `${entryName}_AUTH`,
          is_admin: false,
          bracket_submitted: false,
          password: cleanPass
        }).catch(() => {});

        await supabase.from('payments').insert({
          user_name: entryName,
          amount: 5.0,
          paid: false,
        });
      }

      onNameSubmit(cleanName, true, false);
    } catch (err) {
      console.error('Account creation error:', err);
      onNameSubmit(cleanName, true, false);
    } finally {
      setLoading(false);
    }
  };

  const handleSetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanPass = password.trim();
    if (cleanPass.length < 3) return setError('Please enter a password with at least 3 characters.');
    if (cleanPass !== confirmPassword.trim()) return setError('Passwords do not match. Please re-enter.');

    setLoading(true);
    const cleanName = name.trim();

    localStorage.setItem(`cfb_pw_${cleanName.toLowerCase()}`, cleanPass);

    try {
      await supabase.from('users').insert({
        display_name: `${cleanName}_AUTH`,
        is_admin: false,
        bracket_submitted: false,
        password: cleanPass
      });
    } catch (err) {
      // Ignore
    }

    setLoading(false);
    onNameSubmit(cleanName, false, false);
  };

  const handleAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().toLowerCase() === 'scott' && password === 'cfb') {
      onNameSubmit('Scott', false, true);
    } else {
      setError('Invalid admin credentials.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-[#0a1128] to-slate-950 flex items-center justify-center p-4 font-sans">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 sm:p-8 border-2 border-amber-400">
        
        {/* Header Title */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 bg-amber-500 rounded-full mb-3 shadow-md text-2xl sm:text-3xl">
            🏈
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 mb-1 tracking-tight">
            College Football Playoff
          </h1>
          <p className="text-amber-700 font-bold uppercase tracking-wider text-xs mb-1">
            12-Team Bracket Challenge
          </p>
          <p className="text-gray-600 text-xs sm:text-sm">
            {step === 'admin'
              ? 'Administrator Login'
              : step === 'login'
              ? `Welcome back, ${name}!`
              : step === 'create'
              ? `New Player Registration: ${name}`
              : step === 'set-pw'
              ? `Create Password for ${name}`
              : 'Enter or select your name to begin'}
          </p>
        </div>

        {error && (
          <div className="p-3 mb-4 bg-red-50 border border-red-300 rounded-lg text-red-800 text-xs font-semibold text-center">
            {error}
          </div>
        )}

        {/* STEP 1: INITIAL NAME INPUT & PLAYER LIST */}
        {step === 'initial' && (
          <div className="space-y-6">
            <form onSubmit={handleInitialSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1 text-center">
                  Your Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-transparent text-gray-900 font-bold text-base text-center"
                  placeholder="e.g. John Smith"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={loading || !name.trim()}
                className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 uppercase tracking-wider"
              >
                {loading ? 'Checking...' : 'Continue'} <ArrowRight className="w-5 h-5" />
              </button>
            </form>

            {allPlayers.length > 0 && (
              <div className="pt-4 border-t border-gray-200">
                <p className="text-xs font-extrabold text-gray-500 uppercase mb-2.5 tracking-wider text-center flex items-center justify-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-amber-600" />
                  Registered Players ({allPlayers.length}):
                </p>
                <div className="grid grid-cols-2 gap-2 pr-1">
                  {filteredPlayers.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleInitialSubmit(p)}
                      disabled={loading}
                      className="p-3 text-xs sm:text-sm font-bold text-slate-900 bg-amber-50/80 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors text-center truncate shadow-xs active:scale-95 cursor-pointer"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}
            
            <button
              onClick={() => {
                setStep('admin');
                setName('Scott');
                setPassword('');
                setError('');
              }}
              className="w-full mt-2 text-xs font-bold text-amber-700 hover:underline block text-center"
            >
              Admin Login
            </button>
          </div>
        )}

        {/* STEP 2A: RETURNING USER PASSWORD LOGIN */}
        {step === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Enter Your Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-3 border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 font-bold text-gray-900"
                  placeholder="Enter your password"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !password}
              className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
            >
              {loading ? 'Verifying...' : 'Unlock My Bracket'} <ShieldCheck className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={resetForm}
              className="w-full text-xs text-gray-500 font-bold text-center block hover:text-gray-700"
            >
              ← Back to player list
            </button>
          </form>
        )}

        {/* STEP 2B: NEW USER REGISTRATION */}
        {step === 'create' && (
          <form onSubmit={handleCreateAccountSubmit} className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
              <span className="text-[11px] font-bold text-amber-700 uppercase">New Player Name</span>
              <div className="text-base font-black text-slate-950">{name}</div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Create a Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2.5 border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 font-bold text-gray-900 text-sm"
                  placeholder="Min. 3 characters"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Confirm Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 font-bold text-gray-900 text-sm"
                  placeholder="Re-enter password"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5 text-center">
                How many brackets will you enter?
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setBracketCount(1)}
                  className={`p-3 border-2 rounded-xl text-center transition-all flex flex-col items-center ${
                    bracketCount === 1
                      ? 'border-amber-500 bg-amber-50 text-slate-950 font-bold shadow-sm'
                      : 'border-gray-200 hover:border-gray-300 text-gray-600 bg-white'
                  }`}
                >
                  <Users className="w-5 h-5 mb-0.5 text-amber-600" />
                  <span className="font-bold text-xs sm:text-sm">1 Bracket</span>
                  <span className="text-[11px] font-semibold text-gray-500">$5.00</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBracketCount(2)}
                  className={`p-3 border-2 rounded-xl text-center transition-all flex flex-col items-center ${
                    bracketCount === 2
                      ? 'border-amber-500 bg-amber-100/70 text-slate-950 font-bold shadow-sm'
                      : 'border-gray-200 hover:border-gray-300 text-gray-600 bg-white'
                  }`}
                >
                  <Layers className="w-5 h-5 mb-0.5 text-amber-600" />
                  <span className="font-bold text-xs sm:text-sm">2 Brackets</span>
                  <span className="text-[11px] font-extrabold text-amber-700">$10.00</span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !password || !confirmPassword}
              className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2 uppercase tracking-wider"
            >
              {loading ? 'Creating Account...' : 'Create Account & Start Picks'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={resetForm}
              className="w-full text-xs text-gray-500 font-bold text-center block hover:text-gray-700 pt-1"
            >
              ← Back to change name
            </button>
          </form>
        )}

        {/* STEP 2C: SET PASSWORD FOR EXISTING USER */}
        {step === 'set-pw' && (
          <form onSubmit={handleSetPasswordSubmit} className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center text-xs text-slate-900 font-medium">
              Please create a password for your account to secure your playoff picks.
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Create Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2.5 border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 font-bold text-gray-900 text-sm"
                  placeholder="Min. 3 characters"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Confirm Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 font-bold text-gray-900 text-sm"
                  placeholder="Re-enter password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !password || !confirmPassword}
              className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 uppercase tracking-wider"
            >
              {loading ? 'Saving...' : 'Save Password & Enter'}
            </button>

            <button
              type="button"
              onClick={resetForm}
              className="w-full text-xs text-gray-500 font-bold text-center block hover:text-gray-700 pt-1"
            >
              ← Back to player list
            </button>
          </form>
        )}

        {/* STEP 3: ADMIN LOGIN */}
        {step === 'admin' && (
          <form onSubmit={handleAdminSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Admin Username</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2.5 border-2 border-gray-300 rounded-xl font-bold text-gray-900"
                placeholder="Scott"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Admin Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 border-2 border-gray-300 rounded-xl font-bold text-gray-900"
                placeholder="Password"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-slate-900 hover:bg-black text-white font-bold py-3 rounded-xl shadow-md"
            >
              Admin Login
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="w-full text-xs text-amber-700 font-bold mt-2 hover:underline block text-center"
            >
              ← Back to Player Login
            </button>
          </form>
        )}

        <div className="mt-6 p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-center">
          <p className="text-xs text-slate-900 font-bold mb-0.5">Entry Fee: $5.00 per bracket</p>
          <p className="text-[11px] text-amber-800">
            Maximum 2 brackets per player. Submit your picks before kickoff!
          </p>
        </div>

      </div>
    </div>
  );
}
