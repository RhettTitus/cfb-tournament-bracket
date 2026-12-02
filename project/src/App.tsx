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

      setSaveMsg('Playoff se
