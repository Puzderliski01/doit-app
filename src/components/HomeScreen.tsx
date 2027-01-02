import React, { useMemo, useState, useCallback } from 'react';
import { Task, FitnessEntry, UserProfile, FilterStatus } from '../types';
import {
  CheckSquare, Clock, AlertTriangle, ChevronRight, Flame, Calendar, TrendingUp,
  Target, ArrowRight, Play, Plus, Dumbbell, CheckCircle2, BookOpen, Timer,
  Lightbulb, BarChart3, Moon, Sun, Droplets, StickyNote, Smile, X, Trophy, Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MUSCLE_GROUP_ICONS, getRankInfo, calculateRank } from '../utils/fitness';
import { unifiedProfile, EMPTY_HOUSE_XP_SUMMARY, type HouseXPSummary } from '../house/xpBridge';
import { isOverdue as checkOverdue } from '../utils/dateHelpers';
import { getLocale, pickText } from '../i18n';
import { WeeklyPlanCard } from './WeeklyPlanCard';
import { WeeklyInsightsCard } from './WeeklyInsightsCard';
import { BrandMark } from './BrandMark';

interface HomeScreenProps {
  theme: 'dark' | 'light';
  userName: string;
  tasks: Task[];
  fitnessEntries: FitnessEntry[];
  totalWorkoutsLogged: number;
  userProfile: UserProfile;
  /** Kućni XP/bodovi — ulaze u ukupan XP i rang (Faza 2: Zadaci ↔ Fitnes) */
  houseSummary?: HouseXPSummary;
  onSelectWorkout: (id: string) => void;
  onNavigateToView: (view: string, filter?: FilterStatus) => void;
  onNewTask: () => void;
  onLogWorkout: () => void;
  /** Faza 4 / 1: primena predloga nedeljnog plana (dueDate izmene) */
  onApplyWeeklyPlan?: (updates: { taskId: string; dueDate: string }[]) => void;
}

const MOOD_EMOJI: Record<string, string> = {
  energized: '⚡', great: '🔥', good: '👍', tired: '😅', exhausted: '💀',
};

const MOTIVATIONAL_QUOTES: { sr: { text: string; author: string }; en: { text: string; author: string } }[] = [
  {
    sr: { text: 'Tajna uspeha je u tome da počneš.', author: 'Mark Tven' },
    en: { text: 'The secret of getting ahead is getting started.', author: 'Mark Twain' },
  },
  {
    sr: { text: 'Nije stvar u tome da li imaš vremena, već da ga napraviš.', author: 'Nepoznato' },
    en: { text: "It's not about having time. It's about making time.", author: 'Unknown' },
  },
  {
    sr: { text: 'Mala svakodnevna poboljšanja vode do zapanjujućih rezultata.', author: 'Robin Šarma' },
    en: { text: 'Small daily improvements lead to stunning results.', author: 'Robin Sharma' },
  },
  {
    sr: { text: 'Disciplina je birati ono što najviše želiš umesto onoga što želiš sada.', author: 'Nepoznato' },
    en: { text: 'Discipline is choosing what you want most over what you want now.', author: 'Unknown' },
  },
  {
    sr: { text: 'Tvoje telo može da izdrži skoro sve. Um treba da ubediš.', author: 'Nepoznato' },
    en: { text: "Your body can stand almost anything. It's your mind you have to convince.", author: 'Unknown' },
  },
  {
    sr: { text: 'Jedini loš trening je onaj koji se nije desio.', author: 'Nepoznato' },
    en: { text: "The only bad workout is the one that didn't happen.", author: 'Unknown' },
  },
  {
    sr: { text: 'Napredak, a ne savršenstvo.', author: 'Nepoznato' },
    en: { text: 'Progress, not perfection.', author: 'Unknown' },
  },
  {
    sr: { text: 'Ne broj dane. Učini da se dani računaju.', author: 'Muhamed Ali' },
    en: { text: "Don't count the days. Make the days count.", author: 'Muhammad Ali' },
  },
  {
    sr: { text: 'Snaga ne dolazi od onoga što možeš, već od savladavanja onoga što si mislio da ne možeš.', author: 'Nepoznato' },
    en: { text: "Strength doesn't come from what you can do. It comes from overcoming the things you once thought you couldn't.", author: 'Unknown' },
  },
  {
    sr: { text: 'Što više radiš, to više sreće imaš.', author: 'Gari Plejer' },
    en: { text: 'The harder you work, the luckier you get.', author: 'Gary Player' },
  },
];

const DAILY_TIPS: { icon: string; titleSr: string; titleEn: string; tipSr: string; tipEn: string }[] = [
  {
    icon: '🧠', titleSr: 'Produktivnost', titleEn: 'Productivity',
    tipSr: 'Pravilo 2 minuta: ako nešto traje kraće od 2 minuta, uradi ga odmah.',
    tipEn: 'Try the 2-minute rule: if it takes less than 2 minutes, do it now.',
  },
  {
    icon: '💪', titleSr: 'Fitnes', titleEn: 'Fitness',
    tipSr: 'Dani odmora su dani rasta. Mišići se obnavljaju dok odmaraš.',
    tipEn: 'Rest days are growth days. Your muscles rebuild during rest.',
  },
  {
    icon: '🎯', titleSr: 'Fokus', titleEn: 'Focus',
    tipSr: 'Radi u blokovima od 25 minuta sa pauzom od 5 minuta (Pomodoro).',
    tipEn: 'Work in 25-minute focus blocks with 5-minute breaks (Pomodoro).',
  },
  {
    icon: '💤', titleSr: 'Oporavak', titleEn: 'Recovery',
    tipSr: 'Ciljaj 7–9 sati sna za najbolji oporavak i performanse.',
    tipEn: 'Aim for 7-9 hours of sleep for optimal recovery and performance.',
  },
  {
    icon: '🥗', titleSr: 'Ishrana', titleEn: 'Nutrition',
    tipSr: 'Unesi proteine u roku od 30 minuta posle treninga za najbolji efekat.',
    tipEn: 'Eat protein within 30 minutes after your workout for best results.',
  },
  {
    icon: '⏰', titleSr: 'Tajming', titleEn: 'Timing',
    tipSr: 'Mozak je najbistriji 2–4 sata posle buđenja. Tada radi najzahtevniji posao.',
    tipEn: 'Your brain is sharpest 2-4 hours after waking. Schedule deep work then.',
  },
  {
    icon: '🧘', titleSr: 'Svesnost', titleEn: 'Mindfulness',
    tipSr: 'Udahni duboko tri puta pre zadatka. To resetuje fokus.',
    tipEn: 'Take 3 deep breaths before starting a task. It resets your focus.',
  },
  {
    icon: '💧', titleSr: 'Hidratacija', titleEn: 'Hydration',
    tipSr: 'Popij vodu prvo ujutru. Probudiš se dehidriran.',
    tipEn: 'Drink water first thing in the morning. You wake up dehydrated.',
  },
];

const MOOD_OPTIONS = [
  { value: 'energized', emoji: '⚡', sr: 'Energično', en: 'Energized' },
  { value: 'great', emoji: '🔥', sr: 'Odlično', en: 'Great' },
  { value: 'good', emoji: '👍', sr: 'Dobro', en: 'Good' },
  { value: 'tired', emoji: '😅', sr: 'Umorno', en: 'Tired' },
  { value: 'exhausted', emoji: '💀', sr: 'Iscrpljeno', en: 'Exhausted' },
];

const QUICK_SHORTCUTS: {
  key: string;
  sr: string;
  en: string;
  icon: React.ReactNode;
  view: string;
  filter?: FilterStatus;
}[] = [
  { key: 'tasks', sr: 'Zadaci', en: 'Tasks', icon: <CheckSquare className="w-3.5 h-3.5" />, view: 'tasks' },
  { key: 'study', sr: 'Učenje', en: 'Study', icon: <BookOpen className="w-3.5 h-3.5" />, view: 'study' },
  { key: 'fitness', sr: 'Fitnes', en: 'Fitness', icon: <Dumbbell className="w-3.5 h-3.5" />, view: 'fitness' },
  { key: 'today', sr: 'Danas', en: 'Today', icon: <Calendar className="w-3.5 h-3.5" />, view: 'tasks', filter: 'today' },
  { key: 'overdue', sr: 'Prekoračeno', en: 'Overdue', icon: <AlertTriangle className="w-3.5 h-3.5" />, view: 'tasks', filter: 'overdue' },
  { key: 'done', sr: 'Završeno', en: 'Done', icon: <CheckCircle2 className="w-3.5 h-3.5" />, view: 'tasks', filter: 'completed' },
  { key: 'stats', sr: 'Statistika', en: 'Stats', icon: <BarChart3 className="w-3.5 h-3.5" />, view: 'fitness' },
];

const PRIORITY_COLORS = {
  urgent: { bg: 'bg-[#c24b3e]', text: 'text-[#c24b3e]', light: 'bg-[#c24b3e]/10 text-[#a83a2e]', border: 'border-[#c24b3e]/20' },
  high: { bg: 'bg-[#c6a667]', text: 'text-[#c6a667]', light: 'bg-[#c6a667]/10 text-[#7a6233]', border: 'border-[#c6a667]/20' },
  medium: { bg: 'bg-[#6e8ca0]', text: 'text-[#6e8ca0]', light: 'bg-[#6e8ca0]/10 text-[#52707f]', border: 'border-[#6e8ca0]/20' },
  low: { bg: 'bg-[#7f9c78]', text: 'text-[#7f9c78]', light: 'bg-[#7f9c78]/10 text-[#5f7c58]', border: 'border-[#7f9c78]/20' },
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  theme,
  userName,
  tasks,
  fitnessEntries,
  totalWorkoutsLogged,
  userProfile,
  houseSummary = EMPTY_HOUSE_XP_SUMMARY,
  onSelectWorkout,
  onNavigateToView,
  onNewTask,
  onLogWorkout,
  onApplyWeeklyPlan,
}) => {
  const isLight = theme === 'light';
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  const [moodToday, setMoodToday] = useState<string | null>(() => {
    try { return localStorage.getItem(`doit-mood-${today}`); } catch { return null; }
  });
  const [waterCount, setWaterCount] = useState<number>(() => {
    try { return parseInt(localStorage.getItem(`doit-water-${today}`) || '0', 10); } catch { return 0; }
  });
  const [showQuickNote, setShowQuickNote] = useState(false);
  const [quickNoteText, setQuickNoteText] = useState('');

  // Task stats
  const pendingTasks = tasks.filter(t => !t.completed);
  const overdueTasks = pendingTasks.filter(t => new Date(t.dueDate) < now);
  const dueTodayTasks = pendingTasks.filter(t => t.dueDate.slice(0, 10) === today);
  const doneToday = tasks.filter(t => t.completed && t.completedAt?.slice(0, 10) === today);
  const completedTasks = tasks.filter(t => t.completed);
  const hasTasks = tasks.length > 0;
  const hasFitness = fitnessEntries.length > 0;
  const isNewUser = !hasTasks && !hasFitness;

  // Focus task
  const focusTask = useMemo(() => {
    const urgentOverdue = overdueTasks.filter(t => t.priority === 'urgent');
    if (urgentOverdue.length > 0) return urgentOverdue[0];
    const highOverdue = overdueTasks.filter(t => t.priority === 'high');
    if (highOverdue.length > 0) return highOverdue[0];
    if (overdueTasks.length > 0) return overdueTasks[0];
    const urgentToday = dueTodayTasks.filter(t => t.priority === 'urgent');
    if (urgentToday.length > 0) return urgentToday[0];
    const highToday = dueTodayTasks.filter(t => t.priority === 'high');
    if (highToday.length > 0) return highToday[0];
    if (dueTodayTasks.length > 0) return dueTodayTasks[0];
    return [...pendingTasks].sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())[0] || null;
  }, [overdueTasks, dueTodayTasks, pendingTasks]);

  // Upcoming tasks (next 5)
  const upcomingTasks = useMemo(() => {
    return pendingTasks
      .filter(t => !checkOverdue(t.dueDate, t.completed))
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
      .slice(0, 5);
  }, [pendingTasks]);

  // Recently completed (last 5)
  const recentCompleted = useMemo(() => {
    return [...completedTasks]
      .sort((a, b) => new Date(b.completedAt || 0).getTime() - new Date(a.completedAt || 0).getTime())
      .slice(0, 5);
  }, [completedTasks]);

  // Weekly dots (last 7 days)
  const weeklyDots = useMemo(() => {
    const dots = [];
    const locale = getLocale();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const dayCompleted = tasks.filter(t => t.completed && t.completedAt?.slice(0, 10) === dateStr).length;
      const dayLabel = d.toLocaleDateString(locale, { weekday: 'short' });
      dots.push({ date: dateStr, count: dayCompleted, label: dayLabel, isToday: i === 0 });
    }
    return dots;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks]);

  // Productivity score
  const productivityScore = useMemo(() => {
    if (tasks.length === 0) return 0;
    return Math.round((completedTasks.length / tasks.length) * 100);
  }, [tasks, completedTasks]);

  // Focus time
  const focusMinutes = useMemo(() => {
    return [...dueTodayTasks, ...overdueTasks].reduce((sum, t) => sum + (t.estimatedMinutes || 30), 0);
  }, [dueTodayTasks, overdueTasks]);

  // Streak
  const streak = userProfile.fitnessStats?.currentStreak || 0;
  const weeklyGoal = userProfile.goals?.includes('endurance') ? 5 : 4;
  const thisWeekWorkouts = fitnessEntries.filter(e => {
    const d = new Date(e.date);
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    return d >= startOfWeek;
  }).length;

  // Daily quote (deterministic by date)
  const dailyQuote = useMemo(() => {
    const dayOfYear = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000);
    return MOTIVATIONAL_QUOTES[dayOfYear % MOTIVATIONAL_QUOTES.length];
  }, [now]);

  // Daily tip (deterministic by date)
  const dailyTip = useMemo(() => {
    const dayOfYear = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000);
    return DAILY_TIPS[dayOfYear % DAILY_TIPS.length];
  }, [now]);

  // Water goal
  const waterGoal = 8;
  const saveWater = useCallback((count: number) => {
    try { localStorage.setItem(`doit-water-${today}`, String(count)); } catch {}
  }, [today]);

  const saveMood = useCallback((mood: string) => {
    try { localStorage.setItem(`doit-mood-${today}`, mood); } catch {}
    setMoodToday(mood);
  }, [today]);

  const getGreeting = () => {
    const hour = now.getHours();
    if (hour < 12) return pickText('Dobro jutro', 'Good morning');
    if (hour < 18) return pickText('Dobar dan', 'Good afternoon');
    return pickText('Dobro veče', 'Good evening');
  };

  const getTimeIcon = () => {
    const hour = now.getHours();
    if (hour < 18) return <Sun className="w-3.5 h-3.5 text-[#c6a667]" />;
    return <Moon className="w-3.5 h-3.5 text-[#c6a667]" />;
  };

  const getMotivationalLine = () => {
    if (overdueTasks.length > 0) {
      return overdueTasks.length === 1
        ? pickText('1 prekoračen zadatak traži pažnju', '1 overdue task needs your attention')
        : pickText(`${overdueTasks.length} prekoračenih zadataka traži pažnju`, `${overdueTasks.length} overdue tasks need your attention`);
    }
    if (dueTodayTasks.length > 0) {
      return dueTodayTasks.length === 1
        ? pickText('Danas te čeka 1 zadatak', 'You have 1 task to crush today')
        : pickText(`Danas te čeka ${dueTodayTasks.length} zadataka`, `You have ${dueTodayTasks.length} tasks to crush today`);
    }
    if (pendingTasks.length === 0 && completedTasks.length > 0) {
      return pickText('Svi zadaci su završeni! Bravo', "All tasks done! You're on fire");
    }
    if (pendingTasks.length === 0) {
      return pickText('Počni prvim zadatkom', 'Start by creating your first task');
    }
    return pendingTasks.length === 1
      ? pickText('1 zadatak te čeka', '1 task waiting for you')
      : pickText(`${pendingTasks.length} zadataka te čeka`, `${pendingTasks.length} tasks waiting for you`);
  };

  // Smart scheduling suggestion
  const schedulingSuggestion = useMemo(() => {
    if (overdueTasks.length >= 3) {
      return {
        text: pickText('Imaš više prekoračenih zadataka. Razmisli da neke prebaciš.', 'You have many overdue tasks. Consider rescheduling some.'),
        icon: '📅',
        action: () => onNavigateToView('tasks', 'overdue'),
      };
    }
    if (dueTodayTasks.length >= 5) {
      return {
        text: pickText('Težak dan! Fokusiraj se prvo na važne zadatke.', 'Heavy day! Focus on high-priority tasks first.'),
        icon: '🎯',
        action: () => onNavigateToView('tasks', 'today'),
      };
    }
    if (doneToday.length >= 3 && dueTodayTasks.length <= 1) {
      return {
        text: pickText('Odličan napredak! Vreme za trening?', 'Great progress! Time for a workout?'),
        icon: '💪',
        action: onLogWorkout,
      };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overdueTasks, dueTodayTasks, doneToday, onNavigateToView, onLogWorkout]);

  // Upcoming deadline urgency
  const urgentDeadline = useMemo(() => {
    const nextTask = upcomingTasks[0];
    if (!nextTask) return null;
    const diff = new Date(nextTask.dueDate).getTime() - now.getTime();
    const hours = Math.floor(diff / 3600000);
    if (hours < 2) {
      return {
        task: nextTask,
        urgency: 'critical' as const,
        text: pickText(`${Math.max(0, hours)}h do roka!`, `${hours}h left!`),
      };
    }
    if (hours < 24) {
      return {
        task: nextTask,
        urgency: 'soon' as const,
        text: pickText(`${hours}h do roka`, `${hours}h left`),
      };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcomingTasks]);

  const cardCls = `rounded-2xl border ${isLight ? 'bg-white border-black/[0.05]' : 'bg-white/[0.02] border-white/[0.06]'}`;
  const sectionLabelCls = `text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-stone-500' : 'text-white/45'}`;
  const subtleTextCls = isLight ? 'text-stone-400' : 'text-white/35';

  const dateLabel = now.toLocaleDateString(getLocale(), { weekday: 'long', month: 'long', day: 'numeric' });
  const quoteText = pickText(dailyQuote.sr.text, dailyQuote.en.text);
  const quoteAuthor = pickText(dailyQuote.sr.author, dailyQuote.en.author);
  const tipTitle = pickText(dailyTip.titleSr, dailyTip.titleEn);
  const tipBody = pickText(dailyTip.tipSr, dailyTip.tipEn);

  const stats = [
    {
      key: 'productivity',
      show: hasTasks,
      label: pickText('Produktivnost', 'Productivity'),
      value: `${productivityScore}%`,
      sub: `${completedTasks.length}/${tasks.length}`,
      icon: <TrendingUp className="w-4 h-4" />,
      filter: 'completed' as FilterStatus,
    },
    {
      key: 'today',
      show: dueTodayTasks.length > 0,
      label: pickText('Danas', 'Today'),
      value: dueTodayTasks.length,
      sub: pickText(`${focusMinutes} min fokusa`, `${focusMinutes}min focus`),
      icon: <Calendar className="w-4 h-4" />,
      filter: 'today' as FilterStatus,
    },
    {
      key: 'overdue',
      show: overdueTasks.length > 0,
      label: pickText('Prekoračeno', 'Overdue'),
      value: overdueTasks.length,
      sub: pickText('Traži akciju', 'Needs action'),
      icon: <AlertTriangle className="w-4 h-4" />,
      filter: 'overdue' as FilterStatus,
    },
    {
      key: 'doneToday',
      show: doneToday.length > 0,
      label: pickText('Završeno danas', 'Done Today'),
      value: doneToday.length,
      sub: pickText('Nastavi tako', 'Keep going'),
      icon: <Zap className="w-4 h-4" />,
      filter: 'completed' as FilterStatus,
    },
  ].filter(stat => stat.show);

  const shortcutsRow = (
    <div className="-mx-1 px-1 overflow-x-auto scrollbar-none">
      <div className="flex items-center gap-2 w-max py-0.5">
        {QUICK_SHORTCUTS.map((shortcut) => (
          <button
            key={shortcut.key}
            type="button"
            onClick={() => onNavigateToView(shortcut.view, shortcut.filter)}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-9 rounded-full border text-[11px] font-medium transition-all active:scale-95 ${
              isLight
                ? 'bg-white border-black/[0.07] text-stone-600 hover:border-black/[0.14] hover:text-stone-900'
                : 'bg-white/[0.02] border-white/[0.08] text-white/60 hover:bg-white/[0.05] hover:text-white/85'
            }`}
          >
            {shortcut.icon}
            <span>{pickText(shortcut.sr, shortcut.en)}</span>
          </button>
        ))}
      </div>
    </div>
  );

  const tipContent = (
    <div className="flex items-start gap-3">
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
        isLight ? 'bg-black/[0.04]' : 'bg-white/[0.04]'
      }`}>
        <Lightbulb className={`w-4 h-4 ${isLight ? 'text-stone-500' : 'text-white/45'}`} />
      </div>
      <div className="flex-1 min-w-0">
        <p className={sectionLabelCls}>
          {dailyTip.icon} {tipTitle}
        </p>
        <p className={`text-xs mt-1.5 leading-relaxed ${isLight ? 'text-stone-600' : 'text-white/55'}`}>
          {tipBody}
        </p>
      </div>
    </div>
  );

  return (
    <div className="space-y-3.5 pb-24">
      {/* Compact Hero Greeting Header */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className={`relative rounded-2xl p-4 sm:p-5 overflow-hidden border ${
          isLight
            ? 'bg-white border-black/[0.05] shadow-[0_1px_2px_rgba(26,25,23,0.03)]'
            : 'bg-white/[0.025] border-white/[0.06]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark size={44} />
            <div className="min-w-0">
              <h1 className={`text-lg sm:text-xl font-medium leading-snug tracking-tight ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>
                {getGreeting()}, {userName || pickText('prijatelju', 'there')}
              </h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                {getTimeIcon()}
                <p className={`text-[11px] tracking-wide truncate ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
                  {dateLabel}
                </p>
              </div>
            </div>
          </div>

          {userProfile.fitnessStats && (() => {
            // Ukupan XP = trening + kuća; rang se računa iz zbira (unifiedProfile).
            const unified = unifiedProfile(userProfile.fitnessStats, houseSummary);
            const rankInfo = getRankInfo(calculateRank(unified.totalXP));
            return rankInfo ? (
              <div
                title={`${unified.totalXP} XP (${unified.workoutXP} ${pickText('trening', 'workout')} + ${unified.houseXP} ${pickText('kuća', 'home')})`}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full shrink-0 border ${
                  isLight ? 'bg-white border-black/[0.07]' : 'bg-white/[0.03] border-white/[0.07]'
                }`}
              >
                <span className="text-sm">{rankInfo.icon}</span>
                <span className="text-[10px] font-semibold tracking-[0.06em]" style={{ color: rankInfo.color }}>
                  {rankInfo.rank}
                </span>
              </div>
            ) : null;
          })()}
        </div>
        <p className={`text-xs sm:text-sm mt-3 ${isLight ? 'text-stone-600' : 'text-white/55'}`}>
          {getMotivationalLine()}
        </p>
      </motion.div>

      {isNewUser ? (
        <>
          {/* Welcome / empty state for new users */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
            className={`text-center py-10 px-5 ${cardCls}`}
          >
            <div className="mb-4 flex justify-center">
              <BrandMark size={56} />
            </div>
            <p className={`text-lg font-heading font-medium ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>
              {pickText('Dobrodošli u DoIT', 'Welcome to your space')}
            </p>
            <p className={`text-xs mt-2 max-w-[260px] mx-auto leading-relaxed ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
              {pickText('Tvoj prostor za zadatke, kuću i trening. Počni prvim zadatkom.', 'Your space for tasks, home and training. Start with your first task.')}
            </p>
            <button
              type="button"
              onClick={onNewTask}
              className="mt-6 px-6 py-2.5 rounded-full bg-[#c6a667] text-[#14120e] font-semibold text-xs hover:bg-[#d0b078] active:scale-95 transition-all"
            >
              {pickText('Prvi zadatak', 'First task')}
            </button>
            <button
              type="button"
              onClick={onLogWorkout}
              className={`mt-2 block mx-auto px-4 py-1.5 text-[11px] font-medium transition-colors ${
                isLight ? 'text-stone-500 hover:text-stone-700' : 'text-white/40 hover:text-white/65'
              }`}
            >
              {pickText('ili zapiši prvi trening', 'or log your first workout')}
            </button>
          </motion.div>

          {shortcutsRow}

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className={`${cardCls} p-4`}
          >
            {tipContent}
          </motion.div>
        </>
      ) : (
        <>
          {/* Urgent Deadline Alert */}
          {urgentDeadline && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              onClick={() => onNavigateToView('tasks', 'today')}
              className={`w-full text-left rounded-2xl p-3 flex items-center gap-3 border transition-all active:scale-[0.99] ${
                urgentDeadline.urgency === 'critical'
                  ? isLight ? 'bg-[#c24b3e]/[0.06] border-[#c24b3e]/20' : 'bg-[#c24b3e]/[0.08] border-[#c24b3e]/25'
                  : isLight ? 'bg-[#c6a667]/[0.08] border-[#c6a667]/25' : 'bg-[#c6a667]/[0.06] border-[#c6a667]/20'
              }`}
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                urgentDeadline.urgency === 'critical' ? 'bg-[#c24b3e]/15' : 'bg-[#c6a667]/15'
              }`}>
                <Timer className={`w-4 h-4 ${urgentDeadline.urgency === 'critical' ? 'text-[#c24b3e]' : 'text-[#c6a667]'}`} />
              </div>
              <div className="flex-1 min-w-0">
                <p className={`text-xs font-medium truncate ${isLight ? 'text-stone-700' : 'text-white/75'}`}>
                  {urgentDeadline.task.title}
                </p>
                <p className={`text-[10px] font-semibold uppercase tracking-wider mt-0.5 ${urgentDeadline.urgency === 'critical' ? (isLight ? 'text-[#a83a2e]' : 'text-[#c24b3e]') : (isLight ? 'text-[#7a6233]' : 'text-[#c6a667]')}`}>
                  {urgentDeadline.text}
                </p>
              </div>
              <ChevronRight className={`w-4 h-4 shrink-0 ${subtleTextCls}`} />
            </motion.button>
          )}

          {/* Smart Suggestion */}
          {schedulingSuggestion && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.04 }}
              onClick={schedulingSuggestion.action}
              className={`w-full flex items-center gap-3 p-3 rounded-2xl transition-all active:scale-[0.99] border ${
                isLight ? 'bg-white border-[#c6a667]/30' : 'bg-[#c6a667]/[0.05] border-[#c6a667]/20'
              }`}
            >
              <span className="text-base">{schedulingSuggestion.icon}</span>
              <p className={`text-xs font-medium flex-1 text-left ${isLight ? 'text-stone-700' : 'text-white/65'}`}>
                {schedulingSuggestion.text}
              </p>
              <ArrowRight className={`w-4 h-4 shrink-0 ${subtleTextCls}`} />
            </motion.button>
          )}

          {/* Focus Now Card */}
          {focusTask && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.06 }}
              className={`rounded-2xl p-4 overflow-hidden relative border ${
                isLight ? 'bg-white border-[#c6a667]/30' : 'bg-[#c6a667]/[0.05] border-[#c6a667]/25'
              }`}
            >
              <div className="flex items-center gap-2 mb-2.5">
                <span className={`text-[10px] font-semibold uppercase tracking-[0.15em] ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'}`}>
                  {pickText('Fokusiraj se sada', 'Focus Now')}
                </span>
                {checkOverdue(focusTask.dueDate, focusTask.completed) && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wider ${
                    isLight ? 'bg-[#c24b3e]/10 text-[#a83a2e]' : 'bg-[#c24b3e]/15 text-[#e07a6c]'
                  }`}>
                    {pickText('Prekoračeno', 'Overdue')}
                  </span>
                )}
              </div>

              <div className="flex items-start gap-3">
                <div className={`w-px h-full min-h-[40px] rounded-full shrink-0 ${PRIORITY_COLORS[focusTask.priority].bg}`} />
                <div className="flex-1 min-w-0">
                  <h3 className={`text-base font-heading font-medium leading-snug tracking-tight ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>
                    {focusTask.title}
                  </h3>
                  {focusTask.description && (
                    <p className={`text-xs mt-1 line-clamp-1 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                      {focusTask.description}
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                    <span className={`text-[10px] font-semibold ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                      {focusTask.estimatedMinutes || 30} min
                    </span>
                    {focusTask.subtasks.length > 0 && (
                      <span className={`text-[10px] font-semibold ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                        {focusTask.subtasks.filter(s => s.completed).length}/{focusTask.subtasks.length} {pickText('koraka', 'subtasks')}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateToView('tasks')}
                  aria-label={pickText('Otvori zadatak', 'Open task')}
                  className="shrink-0 w-10 h-10 rounded-full bg-[#c6a667] flex items-center justify-center text-[#14120e] hover:bg-[#d0b078] active:scale-95 transition-all"
                >
                  <Play className="w-4 h-4 ml-0.5" fill="currentColor" />
                </button>
              </div>
            </motion.div>
          )}

          {/* Compact Stats — samo relevantne */}
          {stats.length > 0 && (
            <div className={`grid gap-2.5 ${
              stats.length === 1 ? 'grid-cols-1' : stats.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
            }`}>
              {stats.map((stat, i) => (
                <motion.button
                  key={stat.key}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: 0.08 + i * 0.04 }}
                  onClick={() => onNavigateToView('tasks', stat.filter)}
                  className={`relative p-3.5 rounded-2xl text-left transition-colors active:scale-[0.97] border ${
                    isLight
                      ? 'bg-white border-black/[0.05] hover:border-black/[0.12]'
                      : 'bg-white/[0.025] border-white/[0.06] hover:border-white/[0.12]'
                  }`}
                >
                  <div className={`mb-2 ${subtleTextCls}`}>{stat.icon}</div>
                  <p className={`text-2xl leading-none font-heading font-normal tracking-tight ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>
                    {stat.value}
                  </p>
                  <p className={`text-[9px] font-semibold uppercase tracking-[0.12em] mt-1.5 ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
                    {stat.label}
                  </p>
                  <p className={`text-[10px] mt-0.5 ${subtleTextCls}`}>
                    {stat.sub}
                  </p>
                </motion.button>
              ))}
            </div>
          )}

          {/* Quick Actions + inline Quick Note */}
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={onNewTask}
                className={`flex items-center gap-2.5 p-3 rounded-2xl transition-all active:scale-[0.97] border text-left ${
                  isLight
                    ? 'bg-white border-black/[0.06] hover:border-black/[0.12]'
                    : 'bg-white/[0.025] border-white/[0.07] hover:border-white/[0.12]'
                }`}
              >
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  isLight ? 'bg-black/[0.04] text-stone-600' : 'bg-white/[0.05] text-white/65'
                }`}>
                  <Plus className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className={`block text-[11px] font-semibold truncate ${isLight ? 'text-stone-800' : 'text-white/80'}`}>
                    {pickText('Novi zadatak', 'New task')}
                  </span>
                  <span className={`block text-[10px] mt-0.5 truncate ${subtleTextCls}`}>
                    {pickText('Brzo dodaj', 'Quick add')}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={onLogWorkout}
                className={`flex items-center gap-2.5 p-3 rounded-2xl transition-all active:scale-[0.97] border text-left ${
                  isLight
                    ? 'bg-white border-black/[0.06] hover:border-black/[0.12]'
                    : 'bg-white/[0.025] border-white/[0.07] hover:border-white/[0.12]'
                }`}
              >
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  isLight ? 'bg-[#c6a667]/12 text-[#7a6233]' : 'bg-[#c6a667]/12 text-[#c6a667]'
                }`}>
                  <Dumbbell className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className={`block text-[11px] font-semibold truncate ${isLight ? 'text-stone-800' : 'text-white/80'}`}>
                    {pickText('Trening', 'Workout')}
                  </span>
                  <span className={`block text-[10px] mt-0.5 truncate ${subtleTextCls}`}>
                    {pickText('Zapiši setove', 'Log sets')}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowQuickNote(v => !v)}
                aria-expanded={showQuickNote}
                className={`flex items-center gap-2.5 p-3 rounded-2xl transition-all active:scale-[0.97] border text-left ${
                  showQuickNote
                    ? isLight
                      ? 'bg-[#c6a667]/10 border-[#c6a667]/35'
                      : 'bg-[#c6a667]/10 border-[#c6a667]/30'
                    : isLight
                      ? 'bg-white border-black/[0.06] hover:border-black/[0.12]'
                      : 'bg-white/[0.025] border-white/[0.07] hover:border-white/[0.12]'
                }`}
              >
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  isLight ? 'bg-black/[0.04] text-stone-600' : 'bg-white/[0.05] text-white/65'
                }`}>
                  {showQuickNote ? <X className="w-4 h-4" /> : <StickyNote className="w-4 h-4" />}
                </span>
                <span className="min-w-0">
                  <span className={`block text-[11px] font-semibold truncate ${isLight ? 'text-stone-800' : 'text-white/80'}`}>
                    {pickText('Beleška', 'Note')}
                  </span>
                  <span className={`block text-[10px] mt-0.5 truncate ${subtleTextCls}`}>
                    {pickText('Brza misao', 'Quick thought')}
                  </span>
                </span>
              </button>
            </div>

            <AnimatePresence>
              {showQuickNote && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className={`p-3.5 rounded-2xl border ${isLight ? 'bg-white border-black/[0.06]' : 'bg-white/[0.025] border-white/[0.07]'}`}>
                    <label className={`block text-[10px] font-semibold uppercase tracking-[0.14em] mb-2 ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
                      {pickText('Brza beleška', 'Quick Note')}
                    </label>
                    <textarea
                      value={quickNoteText}
                      onChange={(e) => setQuickNoteText(e.target.value)}
                      placeholder={pickText('Zapiši nešto…', 'Jot something down…')}
                      rows={3}
                      className={`${isLight ? 'input-light' : 'input-dark'} w-full text-xs resize-none`}
                    />
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (quickNoteText.trim()) {
                            try {
                              const notes = JSON.parse(localStorage.getItem('doit-quick-notes') || '[]');
                              notes.push({ text: quickNoteText, date: new Date().toISOString() });
                              localStorage.setItem('doit-quick-notes', JSON.stringify(notes.slice(-50)));
                            } catch {}
                            setQuickNoteText('');
                            setShowQuickNote(false);
                          }
                        }}
                        className="flex-1 min-h-10 py-2 rounded-xl bg-[#c6a667] text-[#14120e] text-xs font-semibold hover:bg-[#d0b078] active:scale-[0.98] transition-all"
                      >
                        {pickText('Sačuvaj belešku', 'Save Note')}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setShowQuickNote(false); setQuickNoteText(''); }}
                        className={`min-h-10 px-4 py-2 rounded-xl text-xs font-medium transition-colors ${
                          isLight ? 'bg-black/[0.04] text-stone-600 hover:bg-black/[0.07]' : 'bg-white/[0.05] text-white/60 hover:bg-white/[0.08]'
                        }`}
                      >
                        {pickText('Otkaži', 'Cancel')}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Quick Shortcuts — horizontal pills */}
          {shortcutsRow}

          {/* Combined Mood + Water Check-in */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className={`${cardCls} p-4 space-y-4`}
          >
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <Smile className="w-3.5 h-3.5 text-[#c6a667]" />
                  <h3 className={sectionLabelCls}>
                    {pickText('Kako se osećaš?', 'How are you feeling?')}
                  </h3>
                </div>
                {moodToday && (
                  <span className={`text-[10px] font-medium ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'}`}>
                    {pickText('Zabeleženo ✓', 'Logged ✓')}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-1">
                {MOOD_OPTIONS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => saveMood(m.value)}
                    aria-pressed={moodToday === m.value}
                    className={`flex flex-col items-center gap-0.5 py-2 rounded-xl flex-1 min-h-0 transition-all active:scale-95 border ${
                      moodToday === m.value
                        ? isLight
                          ? 'bg-[#c6a667]/10 border-[#c6a667]/35'
                          : 'bg-[#c6a667]/10 border-[#c6a667]/30'
                        : isLight
                          ? 'hover:bg-black/[0.03] border-transparent'
                          : 'hover:bg-white/[0.035] border-transparent'
                    }`}
                  >
                    <span className="text-base leading-none">{m.emoji}</span>
                    <span className={`text-[9px] font-medium ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                      {pickText(m.sr, m.en)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className={`h-px ${isLight ? 'bg-black/[0.05]' : 'bg-white/[0.06]'}`} />

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <Droplets className="w-3.5 h-3.5 text-[#c6a667]" />
                  <h3 className={sectionLabelCls}>{pickText('Voda', 'Water Intake')}</h3>
                </div>
                <span className={`text-[10px] font-medium ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                  {waterCount}/{waterGoal} {pickText('čaša', 'glasses')}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mb-2.5">
                {Array.from({ length: waterGoal }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-1 flex-1 rounded-full transition-all ${
                      i < waterCount
                        ? 'bg-[#c6a667]'
                        : isLight ? 'bg-black/[0.07]' : 'bg-white/[0.09]'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={pickText('Ukloni čašu', 'Remove glass')}
                  onClick={() => { const c = Math.max(0, waterCount - 1); setWaterCount(c); saveWater(c); }}
                  className={`w-10 min-h-9 py-1.5 rounded-xl text-sm font-medium transition-all active:scale-95 ${
                    isLight ? 'bg-black/[0.04] text-stone-600 hover:bg-black/[0.07]' : 'bg-white/[0.05] text-white/55 hover:bg-white/[0.08]'
                  }`}
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => { const c = Math.min(waterGoal, waterCount + 1); setWaterCount(c); saveWater(c); }}
                  className="flex-1 min-h-9 px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#c6a667] text-[#14120e] hover:bg-[#d0b078] transition-all active:scale-95"
                >
                  + {pickText('Dodaj čašu', 'Add Glass')}
                </button>
              </div>
            </div>
          </motion.div>

          {/* Weekly Plan & Weekly Insights — samo kada ima zadataka */}
          {hasTasks && (
            <>
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.12 }}
              >
                <WeeklyPlanCard theme={theme} tasks={tasks} onApplyUpdates={onApplyWeeklyPlan} />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.13 }}
              >
                <WeeklyInsightsCard theme={theme} tasks={tasks} fitnessEntries={fitnessEntries} />
              </motion.div>
            </>
          )}

          {/* Upcoming Tasks */}
          {upcomingTasks.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.14 }}
              className={`${cardCls} p-4`}
            >
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <Clock className={`w-3.5 h-3.5 ${subtleTextCls}`} />
                  <h3 className={sectionLabelCls}>{pickText('Predstojeće', 'Upcoming')}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateToView('tasks')}
                  className={`text-[10px] font-medium transition-colors ${isLight ? 'text-stone-500 hover:text-stone-700' : 'text-white/45 hover:text-white/70'}`}
                >
                  {pickText('Sve →', 'View All →')}
                </button>
              </div>
              <div className="space-y-0.5">
                {upcomingTasks.map((task) => {
                  const isToday = task.dueDate.slice(0, 10) === today;
                  const isTomorrow = task.dueDate.slice(0, 10) === new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
                  const relativeDate = isToday
                    ? pickText('Danas', 'Today')
                    : isTomorrow
                      ? pickText('Sutra', 'Tomorrow')
                      : new Date(task.dueDate).toLocaleDateString(getLocale(), { weekday: 'short' });
                  const pc = PRIORITY_COLORS[task.priority];

                  return (
                    <div
                      key={task.id}
                      className={`flex items-center gap-3 p-2 rounded-xl transition-all group ${
                        isLight ? 'hover:bg-black/[0.025]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${pc.bg}`} />
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-medium truncate ${isLight ? 'text-stone-800' : 'text-white/80'}`}>
                          {task.title}
                        </p>
                      </div>
                      <span className={`text-[10px] font-semibold shrink-0 ${
                        isToday
                          ? isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'
                          : isLight ? 'text-stone-500' : 'text-white/40'
                      }`}>
                        {relativeDate}
                      </span>
                      <ChevronRight className={`w-3 h-3 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ${subtleTextCls}`} />
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Fitness Quick Card */}
          {hasFitness && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.15 }}
              className={`${cardCls} p-4`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Flame className={`w-3.5 h-3.5 ${subtleTextCls}`} />
                  <h3 className={sectionLabelCls}>{pickText('Fitnes', 'Fitness')}</h3>
                </div>
                <div className="flex items-center gap-2">
                  {streak > 0 && (
                    <span className={`text-[10px] font-semibold ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'}`}>
                      🔥 {streak}{pickText('d niz', 'd streak')}
                    </span>
                  )}
                  <span className={`text-[10px] ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                    {thisWeekWorkouts}/{weeklyGoal} {pickText('ove nedelje', 'this week')}
                  </span>
                </div>
              </div>

              <div className="mb-3">
                <div className={`h-1 rounded-full overflow-hidden ${isLight ? 'bg-black/[0.07]' : 'bg-white/[0.08]'}`}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, (thisWeekWorkouts / weeklyGoal) * 100)}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                    className="h-full rounded-full bg-[#c6a667]"
                  />
                </div>
              </div>

              {fitnessEntries[0] && (
                <button
                  type="button"
                  onClick={() => onSelectWorkout(fitnessEntries[0].id)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-all text-left ${
                    isLight ? 'bg-black/[0.025] hover:bg-black/[0.045]' : 'bg-white/[0.025] hover:bg-white/[0.045]'
                  }`}
                >
                  <span className="text-lg">{MUSCLE_GROUP_ICONS[fitnessEntries[0].muscleGroup]}</span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-xs font-medium truncate ${isLight ? 'text-stone-800' : 'text-white/80'}`}>
                      {fitnessEntries[0].exerciseName}
                    </span>
                    <span className={`block text-[10px] mt-0.5 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                      {fitnessEntries[0].sets.filter(s => s.completed).length} {pickText('serija', 'sets')} · {new Date(fitnessEntries[0].date).toLocaleDateString(getLocale(), { month: 'short', day: 'numeric' })}
                    </span>
                  </span>
                  {fitnessEntries[0].mood && (
                    <span className="text-base">{MOOD_EMOJI[fitnessEntries[0].mood]}</span>
                  )}
                  <ChevronRight className={`w-4 h-4 shrink-0 ${subtleTextCls}`} />
                </button>
              )}
            </motion.div>
          )}

          {/* Weekly Progress Dots */}
          {hasTasks && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.16 }}
              className={`${cardCls} p-4`}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className={sectionLabelCls}>{pickText('Ove nedelje', 'This Week')}</h3>
                <span className={`text-[10px] font-medium ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                  {weeklyDots.filter(d => d.count > 0).length}/7 {pickText('aktivnih dana', 'active days')}
                </span>
              </div>
              <div className="flex items-end justify-between gap-2">
                {weeklyDots.map((dot) => {
                  const maxCount = Math.max(...weeklyDots.map(d => d.count), 1);
                  const height = dot.count > 0 ? Math.max(16, (dot.count / maxCount) * 40) : 4;
                  return (
                    <div key={dot.date} className="flex flex-col items-center gap-1.5 flex-1">
                      <div
                        className={`w-full max-w-[20px] rounded-full transition-all ${
                          dot.count > 0
                            ? 'bg-[#c6a667]'
                            : isLight ? 'bg-black/[0.07]' : 'bg-white/[0.08]'
                        }`}
                        style={{ height: `${height}px` }}
                      />
                      <span className={`text-[9px] font-medium uppercase tracking-wider ${
                        dot.isToday
                          ? isLight ? 'text-stone-900' : 'text-white'
                          : isLight ? 'text-stone-400' : 'text-white/35'
                      }`}>
                        {dot.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Recently Done */}
          {recentCompleted.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.17 }}
              className={`${cardCls} p-4`}
            >
              <div className="flex items-center gap-2 mb-2.5">
                <CheckCircle2 className={`w-3.5 h-3.5 ${subtleTextCls}`} />
                <h3 className={sectionLabelCls}>{pickText('Nedavno završeno', 'Recently Done')}</h3>
              </div>
              <div className="space-y-0.5">
                {recentCompleted.map((task) => (
                  <div
                    key={task.id}
                    className={`flex items-center gap-3 p-2 rounded-lg ${isLight ? 'hover:bg-black/[0.025]' : 'hover:bg-white/[0.02]'}`}
                  >
                    <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]/70'}`} />
                    <p className={`text-xs font-medium flex-1 truncate line-through ${isLight ? 'text-stone-400' : 'text-white/35'}`}>
                      {task.title}
                    </p>
                    <span className={`text-[9px] font-medium shrink-0 ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                      {task.completedAt ? new Date(task.completedAt).toLocaleTimeString(getLocale(), { hour: 'numeric', minute: '2-digit' }) : ''}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Your Stats */}
          {completedTasks.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.18 }}
              className={`${cardCls} p-4`}
            >
              <div className="flex items-center gap-2 mb-3">
                <Trophy className="w-3.5 h-3.5 text-[#c6a667]" />
                <h3 className={sectionLabelCls}>{pickText('Tvoja statistika', 'Your Stats')}</h3>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className={`text-center py-3 rounded-xl ${isLight ? 'bg-black/[0.025]' : 'bg-white/[0.03]'}`}>
                  <p className={`text-lg font-heading font-normal ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>{completedTasks.length}</p>
                  <p className={`text-[9px] font-semibold uppercase tracking-[0.08em] mt-1 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                    {pickText('Ukupno završeno', 'Total Done')}
                  </p>
                </div>
                <div className={`text-center py-3 rounded-xl ${isLight ? 'bg-black/[0.025]' : 'bg-white/[0.03]'}`}>
                  <p className={`text-lg font-heading font-normal ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>{streak}</p>
                  <p className={`text-[9px] font-semibold uppercase tracking-[0.08em] mt-1 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                    {pickText('Niz dana', 'Day Streak')}
                  </p>
                </div>
                <div className={`text-center py-3 rounded-xl ${isLight ? 'bg-black/[0.025]' : 'bg-white/[0.03]'}`}>
                  <p className={`text-lg font-heading font-normal ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>{totalWorkoutsLogged}</p>
                  <p className={`text-[9px] font-semibold uppercase tracking-[0.08em] mt-1 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                    {pickText('Treninga', 'Workouts')}
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {/* Merged Quote + Daily Tip */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.2 }}
            className={`${cardCls} p-4 space-y-3`}
          >
            <div>
              <p className={`text-[13px] italic leading-relaxed font-heading ${isLight ? 'text-stone-700' : 'text-white/65'}`}>
                &ldquo;{quoteText}&rdquo;
              </p>
              <p className={`text-[10px] mt-1.5 uppercase tracking-[0.15em] ${subtleTextCls}`}>
                {quoteAuthor}
              </p>
            </div>
            <div className={`h-px ${isLight ? 'bg-black/[0.05]' : 'bg-white/[0.06]'}`} />
            {tipContent}
          </motion.div>
        </>
      )}
    </div>
  );
};
