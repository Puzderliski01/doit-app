import React, { useMemo, useState, useCallback } from 'react';
import { Task, Category, FitnessEntry, UserProfile, FilterStatus } from '../types';
import {
  CheckSquare, Clock, AlertTriangle, ChevronRight, Flame, Calendar, Zap,
  Target, TrendingUp, Trophy, ArrowRight, Star, Play, Plus, Dumbbell,
  CheckCircle2, AlertCircle, Sparkles, Circle, BookOpen, Timer, Lightbulb,
  BarChart3, Coffee, Moon, Sun, Droplets, StickyNote, Rocket, Shield,
  Music, Focus, Repeat, Hash, Smile, Frown, Meh, ThumbsUp, Heart, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MUSCLE_GROUP_LABELS, MUSCLE_GROUP_ICONS, MUSCLE_GROUP_COLORS, getRankInfo, calculateRank } from '../utils/fitness';
import { unifiedProfile, EMPTY_HOUSE_XP_SUMMARY, type HouseXPSummary } from '../house/xpBridge';
import { isOverdue as checkOverdue, isDueToday, isDueThisWeek } from '../utils/dateHelpers';
import { WeeklyPlanCard } from './WeeklyPlanCard';
import { WeeklyInsightsCard } from './WeeklyInsightsCard';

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

const MOTIVATIONAL_QUOTES = [
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "It's not about having time. It's about making time.", author: "Unknown" },
  { text: "Small daily improvements lead to stunning results.", author: "Robin Sharma" },
  { text: "Discipline is choosing what you want most over what you want now.", author: "Unknown" },
  { text: "Your body can stand almost anything. It's your mind you have to convince.", author: "Unknown" },
  { text: "The only bad workout is the one that didn't happen.", author: "Unknown" },
  { text: "Progress, not perfection.", author: "Unknown" },
  { text: "Don't count the days. Make the days count.", author: "Muhammad Ali" },
  { text: "Strength doesn't come from what you can do. It comes from overcoming the things you once thought you couldn't.", author: "Unknown" },
  { text: "The harder you work, the luckier you get.", author: "Gary Player" },
];

const DAILY_TIPS = [
  { icon: '🧠', title: 'Productivity', tip: 'Try the 2-minute rule: if it takes less than 2 minutes, do it now.' },
  { icon: '💪', title: 'Fitness', tip: 'Rest days are growth days. Your muscles rebuild during rest.' },
  { icon: '🎯', title: 'Focus', tip: 'Work in 25-minute focus blocks with 5-minute breaks (Pomodoro).' },
  { icon: '💤', title: 'Recovery', tip: 'Aim for 7-9 hours of sleep for optimal recovery and performance.' },
  { icon: '🥗', title: 'Nutrition', tip: 'Eat protein within 30 minutes after your workout for best results.' },
  { icon: '⏰', title: 'Timing', tip: 'Your brain is sharpest 2-4 hours after waking. Schedule deep work then.' },
  { icon: '🧘', title: 'Mindfulness', tip: 'Take 3 deep breaths before starting a task. It resets your focus.' },
  { icon: '💧', title: 'Hydration', tip: 'Drink water first thing in the morning. You wake up dehydrated.' },
];

const MOOD_OPTIONS = [
  { value: 'energized', emoji: '⚡', label: 'Energized' },
  { value: 'great', emoji: '🔥', label: 'Great' },
  { value: 'good', emoji: '👍', label: 'Good' },
  { value: 'tired', emoji: '😅', label: 'Tired' },
  { value: 'exhausted', emoji: '💀', label: 'Exhausted' },
];

const QUICK_SHORTCUTS = [
  { label: 'Tasks', icon: <CheckSquare className="w-4 h-4" />, view: 'tasks' },
  { label: 'Study', icon: <BookOpen className="w-4 h-4" />, view: 'study' },
  { label: 'Fitness', icon: <Dumbbell className="w-4 h-4" />, view: 'fitness' },
  { label: 'Today', icon: <Calendar className="w-4 h-4" />, view: 'tasks', filter: 'today' as const },
  { label: 'Overdue', icon: <AlertTriangle className="w-4 h-4" />, view: 'tasks', filter: 'overdue' as const },
  { label: 'Done', icon: <CheckCircle2 className="w-4 h-4" />, view: 'tasks', filter: 'completed' as const },
  { label: 'Stats', icon: <BarChart3 className="w-4 h-4" />, view: 'fitness' },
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
  const [showMoodPicker, setShowMoodPicker] = useState(false);
  const [waterCount, setWaterCount] = useState<number>(() => {
    try { return parseInt(localStorage.getItem(`doit-water-${today}`) || '0', 10); } catch { return 0; }
  });
  const [showQuickNote, setShowQuickNote] = useState(false);
  const [quickNoteText, setQuickNoteText] = useState('');
  const [celebrateTask, setCelebrateTask] = useState<string | null>(null);

  // Task stats
  const pendingTasks = tasks.filter(t => !t.completed);
  const overdueTasks = pendingTasks.filter(t => new Date(t.dueDate) < now);
  const dueTodayTasks = pendingTasks.filter(t => t.dueDate.slice(0, 10) === today);
  const doneToday = tasks.filter(t => t.completed && t.completedAt?.slice(0, 10) === today);
  const completedTasks = tasks.filter(t => t.completed);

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
    return pendingTasks.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())[0] || null;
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
    return completedTasks
      .sort((a, b) => new Date(b.completedAt || 0).getTime() - new Date(a.completedAt || 0).getTime())
      .slice(0, 5);
  }, [completedTasks]);

  // Weekly dots (last 7 days)
  const weeklyDots = useMemo(() => {
    const dots = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const dayCompleted = tasks.filter(t => t.completed && t.completedAt?.slice(0, 10) === dateStr).length;
      const dayLabel = d.toLocaleDateString('en', { weekday: 'short' });
      dots.push({ date: dateStr, count: dayCompleted, label: dayLabel, isToday: i === 0 });
    }
    return dots;
  }, [tasks, now]);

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
    setShowMoodPicker(false);
  }, [today]);

  const getGreeting = () => {
    const hour = now.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const getTimeIcon = () => {
    const hour = now.getHours();
    if (hour < 12) return <Sun className="w-3.5 h-3.5 text-[#c6a667]" />;
    if (hour < 18) return <Sun className="w-3.5 h-3.5 text-[#c6a667]" />;
    return <Moon className="w-3.5 h-3.5 text-[#c6a667]" />;
  };

  const getMotivationalLine = () => {
    if (overdueTasks.length > 0) return `${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''} need your attention`;
    if (dueTodayTasks.length > 0) return `You have ${dueTodayTasks.length} task${dueTodayTasks.length > 1 ? 's' : ''} to crush today`;
    if (pendingTasks.length === 0 && completedTasks.length > 0) return "All tasks done! You're on fire";
    if (pendingTasks.length === 0) return "Start by creating your first task";
    return `${pendingTasks.length} task${pendingTasks.length > 1 ? 's' : ''} waiting for you`;
  };

  // Task completion celebration
  const triggerCelebration = useCallback((taskTitle: string) => {
    setCelebrateTask(taskTitle);
    setTimeout(() => setCelebrateTask(null), 2000);
  }, []);

  // Smart scheduling suggestion
  const schedulingSuggestion = useMemo(() => {
    if (overdueTasks.length >= 3) return { text: 'You have many overdue tasks. Consider rescheduling some.', icon: '📅', action: () => onNavigateToView('tasks', 'overdue') };
    if (dueTodayTasks.length >= 5) return { text: 'Heavy day! Focus on high-priority tasks first.', icon: '🎯', action: () => onNavigateToView('tasks', 'today') };
    if (doneToday.length >= 3 && dueTodayTasks.length <= 1) return { text: 'Great progress! Time for a workout?', icon: '💪', action: onLogWorkout };
    return null;
  }, [overdueTasks, dueTodayTasks, doneToday, onNavigateToView, onLogWorkout]);

  // Upcoming deadline urgency
  const urgentDeadline = useMemo(() => {
    const nextTask = upcomingTasks[0];
    if (!nextTask) return null;
    const diff = new Date(nextTask.dueDate).getTime() - now.getTime();
    const hours = Math.floor(diff / 3600000);
    if (hours < 2) return { task: nextTask, urgency: 'critical' as const, text: `${hours}h left!` };
    if (hours < 24) return { task: nextTask, urgency: 'soon' as const, text: `${hours}h left` };
    return null;
  }, [upcomingTasks, now]);

  return (
    <div className="space-y-4 pb-24">
      {/* Hero Greeting Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className={`relative rounded-2xl p-5 sm:p-7 overflow-hidden ${
          isLight
            ? 'bg-white border border-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
            : 'bg-white/[0.025] border border-white/[0.06]'
        }`}
      >
        <div className="relative flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3.5 mb-4">
              <img src="/logo1.jpg" alt="DoIT" className="w-11 h-11 rounded-xl object-cover" />
              <div>
                <h1 className={`text-xl sm:text-2xl font-medium tracking-tight ${isLight ? 'text-gray-900' : 'text-white'}`}>
                  {getGreeting()}, {userName || 'there'}
                </h1>
                <div className="flex items-center gap-1.5 mt-1">
                  {getTimeIcon()}
                  <p className={`text-[11px] tracking-wide ${isLight ? 'text-gray-400' : 'text-white/35'}`}>
                    {now.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}
                  </p>
                </div>
              </div>
            </div>
            <p className={`text-sm ${isLight ? 'text-gray-500' : 'text-white/40'}`}>
              {getMotivationalLine()}
            </p>
          </div>

          {userProfile.fitnessStats && (() => {
            // Ukupan XP = trening + kuća; rang se računa iz zbira (unifiedProfile).
            const unified = unifiedProfile(userProfile.fitnessStats, houseSummary);
            const rankInfo = getRankInfo(calculateRank(unified.totalXP));
            return rankInfo ? (
              <div
                title={`${unified.totalXP} XP (${unified.workoutXP} trening + ${unified.houseXP} kuća)`}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full shrink-0 border ${isLight ? 'bg-white border-black/5' : 'bg-white/[0.03] border-white/[0.06]'}`}
              >
                <span className="text-sm">{rankInfo.icon}</span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ color: rankInfo.color }}>{rankInfo.rank}</span>
              </div>
            ) : null;
          })()}
        </div>
      </motion.div>

      {/* Daily Quote */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        className={`rounded-2xl px-5 py-5 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
      >
        <p className={`text-[15px] italic leading-relaxed font-heading ${isLight ? 'text-gray-700' : 'text-white/60'}`}>
          &ldquo;{dailyQuote.text}&rdquo;
        </p>
        <p className={`text-[10px] mt-2 uppercase tracking-[0.15em] ${isLight ? 'text-gray-400' : 'text-white/25'}`}>
          {dailyQuote.author}
        </p>
      </motion.div>

      {/* Side-by-Side Quick Captures */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.08 }}
        className="grid grid-cols-2 gap-3"
      >
        {/* Quick Task Capture */}
        <button
          onClick={onNewTask}
          className={`flex items-center gap-3 p-4 rounded-2xl transition-all active:scale-[0.97] border ${
            isLight
              ? 'bg-white border-black/[0.05] hover:border-black/10'
              : 'bg-white/[0.025] border-white/[0.06] hover:border-white/[0.1]'
          }`}
        >
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isLight ? 'bg-black/[0.04] text-gray-600' : 'bg-white/[0.05] text-white/60'
          }`}>
            <Plus className="w-4 h-4" />
          </div>
          <div className="text-left flex-1 min-w-0">
            <p className={`text-xs font-semibold ${isLight ? 'text-gray-800' : 'text-white/75'}`}>New Task</p>
            <p className={`text-[10px] mt-0.5 ${isLight ? 'text-gray-400' : 'text-white/25'}`}>Quick add it</p>
          </div>
        </button>

        {/* Quick Workout Capture */}
        <button
          onClick={onLogWorkout}
          className={`flex items-center gap-3 p-4 rounded-2xl transition-all active:scale-[0.97] border ${
            isLight
              ? 'bg-white border-black/[0.05] hover:border-black/10'
              : 'bg-white/[0.025] border-white/[0.06] hover:border-white/[0.1]'
          }`}
        >
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isLight ? 'bg-[#c6a667]/10 text-[#7a6233]' : 'bg-[#c6a667]/10 text-[#c6a667]'
          }`}>
            <Dumbbell className="w-4 h-4" />
          </div>
          <div className="text-left flex-1 min-w-0">
            <p className={`text-xs font-semibold ${isLight ? 'text-gray-800' : 'text-white/75'}`}>Workout Mode</p>
            <p className={`text-[10px] mt-0.5 ${isLight ? 'text-gray-400' : 'text-white/25'}`}>Track sets like pro</p>
          </div>
        </button>
      </motion.div>

      {/* Quick Shortcuts Grid */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <div className="grid grid-cols-6 gap-1">
          {QUICK_SHORTCUTS.map((shortcut, i) => (
            <motion.button
              key={shortcut.label}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25, delay: 0.1 + i * 0.03 }}
              onClick={() => onNavigateToView(shortcut.view, shortcut.filter)}
              className="flex flex-col items-center gap-2 py-3 rounded-xl transition-colors active:scale-95 hover:bg-white/[0.04]"
            >
              <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
                isLight ? 'text-gray-500' : 'text-white/45'
              }`}>
                {shortcut.icon}
              </div>
              <span className={`text-[10px] font-medium ${isLight ? 'text-gray-500' : 'text-white/35'}`}>
                {shortcut.label}
              </span>
            </motion.button>
          ))}
        </div>
      </motion.div>

      {/* Weekly Plan (Faza 4 / 1) */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.11 }}
      >
        <WeeklyPlanCard theme={theme} tasks={tasks} onApplyUpdates={onApplyWeeklyPlan} />
      </motion.div>

      {/* Weekly Insights (Faza 4 / 5) */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.115 }}
      >
        <WeeklyInsightsCard theme={theme} tasks={tasks} fitnessEntries={fitnessEntries} />
      </motion.div>

      {/* Mood Check-in */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.12 }}
        className={`rounded-2xl p-4 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Smile className="w-3.5 h-3.5 text-[#c6a667]" />
            <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
              How are you feeling?
            </h3>
          </div>
          {moodToday && (
            <span className={`text-[10px] font-medium ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'}`}>
              Logged ✓
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-1.5">
          {MOOD_OPTIONS.map((m) => (
            <button
              key={m.value}
              onClick={() => saveMood(m.value)}
              className={`flex flex-col items-center gap-1.5 py-2.5 rounded-xl flex-1 transition-all active:scale-95 ${
                moodToday === m.value
                  ? isLight ? 'bg-[#c6a667]/10 border border-[#c6a667]/30' : 'bg-[#c6a667]/10 border border-[#c6a667]/25'
                  : isLight ? 'hover:bg-gray-50 border border-transparent' : 'hover:bg-white/[0.03] border border-transparent'
              }`}
            >
              <span className="text-lg">{m.emoji}</span>
              <span className={`text-[9px] font-medium ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                {m.label}
              </span>
            </button>
          ))}
        </div>
      </motion.div>

      {/* Smart Stats Dashboard */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Productivity',
            value: `${productivityScore}%`,
            sub: `${completedTasks.length}/${tasks.length}`,
            icon: <TrendingUp className="w-4 h-4" />,
            filter: 'completed' as const,
          },
          {
            label: 'Today',
            value: dueTodayTasks.length,
            sub: `${focusMinutes}min focus`,
            icon: <Calendar className="w-4 h-4" />,
            filter: 'today' as const,
          },
          {
            label: 'Overdue',
            value: overdueTasks.length,
            sub: overdueTasks.length > 0 ? 'Needs action' : 'All clear',
            icon: <AlertTriangle className="w-4 h-4" />,
            filter: 'overdue' as const,
          },
          {
            label: 'Done Today',
            value: doneToday.length,
            sub: doneToday.length > 0 ? 'Keep going!' : 'Start strong',
            icon: <Zap className="w-4 h-4" />,
            filter: 'completed' as const,
          },
        ].map((stat, i) => (
          <motion.button
            key={stat.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.15 + i * 0.05 }}
            onClick={() => onNavigateToView('tasks', stat.filter)}
            className={`relative p-4 sm:p-5 rounded-2xl text-left transition-colors active:scale-[0.97] border ${
              isLight
                ? 'bg-white border-black/[0.05] hover:border-black/10'
                : 'bg-white/[0.025] border-white/[0.06] hover:border-white/[0.1]'
            }`}
          >
            <div className={`mb-3 ${isLight ? 'text-gray-400' : 'text-white/35'}`}>{stat.icon}</div>
            <p className={`text-[28px] sm:text-[32px] leading-none font-heading font-normal tracking-tight ${isLight ? 'text-gray-900' : 'text-white'}`}>
              {stat.value}
            </p>
            <p className={`text-[10px] font-semibold uppercase tracking-[0.12em] mt-2 ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
              {stat.label}
            </p>
            <p className={`text-[10px] mt-0.5 ${isLight ? 'text-gray-400/70' : 'text-white/20'}`}>
              {stat.sub}
            </p>
          </motion.button>
        ))}
      </div>

      {/* Upcoming Deadline Alert */}
      {urgentDeadline && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className={`rounded-2xl p-3.5 flex items-center gap-3 border ${
            urgentDeadline.urgency === 'critical'
              ? 'bg-[#c24b3e]/[0.07] border-[#c24b3e]/20'
              : 'bg-[#c6a667]/[0.07] border-[#c6a667]/20'
          }`}
        >
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
            urgentDeadline.urgency === 'critical' ? 'bg-[#c24b3e]/15' : 'bg-[#c6a667]/15'
          }`}>
            <Timer className={`w-4 h-4 ${urgentDeadline.urgency === 'critical' ? 'text-[#c24b3e]' : 'text-[#c6a667]'}`} />
          </div>
          <div className="flex-1 min-w-0">
            <p className={`text-xs font-medium truncate ${isLight ? 'text-gray-700' : 'text-white/70'}`}>
              {urgentDeadline.task.title}
            </p>
            <p className={`text-[10px] font-semibold uppercase tracking-wider mt-0.5 ${urgentDeadline.urgency === 'critical' ? 'text-[#c24b3e]' : 'text-[#c6a667]'}`}>
              {urgentDeadline.text}
            </p>
          </div>
          <ChevronRight className={`w-4 h-4 shrink-0 ${isLight ? 'text-gray-300' : 'text-white/20'}`} />
        </motion.div>
      )}

      {/* Smart Suggestion */}
      {schedulingSuggestion && (
        <motion.button
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          onClick={schedulingSuggestion.action}
          className={`w-full flex items-center gap-3 p-3.5 rounded-2xl transition-all active:scale-[0.98] border ${
            isLight
              ? 'bg-white border-[#c6a667]/25'
              : 'bg-[#c6a667]/[0.05] border-[#c6a667]/20'
          }`}
        >
          <span className="text-lg">{schedulingSuggestion.icon}</span>
          <p className={`text-xs font-medium flex-1 text-left ${isLight ? 'text-gray-700' : 'text-white/60'}`}>
            {schedulingSuggestion.text}
          </p>
          <ArrowRight className={`w-4 h-4 shrink-0 ${isLight ? 'text-gray-400' : 'text-white/30'}`} />
        </motion.button>
      )}

      {/* Water Intake Tracker */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.22 }}
        className={`rounded-2xl p-4 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Droplets className="w-3.5 h-3.5 text-[#c6a667]" />
            <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
              Water Intake
            </h3>
          </div>
          <span className={`text-[10px] font-medium ${isLight ? 'text-gray-400' : 'text-white/25'}`}>
            {waterCount}/{waterGoal} glasses
          </span>
        </div>
        <div className="flex items-center gap-1.5 mb-3">
          {Array.from({ length: waterGoal }).map((_, i) => (
            <motion.div
              key={i}
              initial={false}
              animate={{ scale: i < waterCount ? 1.05 : 1 }}
              className={`h-1 flex-1 rounded-full transition-all ${
                i < waterCount
                  ? 'bg-[#c6a667]'
                  : isLight ? 'bg-black/[0.06]' : 'bg-white/[0.08]'
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { const c = Math.max(0, waterCount - 1); setWaterCount(c); saveWater(c); }}
            className={`w-11 py-2 rounded-xl text-xs font-medium transition-all active:scale-95 ${
              isLight ? 'bg-black/[0.04] text-gray-500 hover:bg-black/[0.07]' : 'bg-white/[0.04] text-white/45 hover:bg-white/[0.07]'
            }`}
          >
            −
          </button>
          <button
            onClick={() => { const c = Math.min(waterGoal, waterCount + 1); setWaterCount(c); saveWater(c); }}
            className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#c6a667] text-[#14120e] hover:bg-[#d0b078] transition-all active:scale-95"
          >
            + Add Glass
          </button>
        </div>
      </motion.div>

      {/* Focus Now Card */}
      {focusTask && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.25 }}
          className={`rounded-2xl p-4 sm:p-5 overflow-hidden relative border ${
            isLight
              ? 'bg-white border-[#c6a667]/25'
              : 'bg-[#c6a667]/[0.04] border-[#c6a667]/20'
          }`}
        >
          <div className="relative">
            <div className="flex items-center gap-2 mb-3">
              <span className={`text-[10px] font-semibold uppercase tracking-[0.15em] ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'}`}>
                Focus Now
              </span>
              {checkOverdue(focusTask.dueDate, focusTask.completed) && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#c24b3e]/10 text-[#c24b3e] text-[9px] font-semibold uppercase tracking-wider">
                  Overdue
                </span>
              )}
            </div>

            <div className="flex items-start gap-3">
              <div className={`w-px h-full min-h-[40px] rounded-full shrink-0 ${PRIORITY_COLORS[focusTask.priority].bg}`} />
              <div className="flex-1 min-w-0">
                <h3 className={`text-base sm:text-lg font-heading font-medium tracking-tight ${isLight ? 'text-gray-900' : 'text-white'}`}>
                  {focusTask.title}
                </h3>
                {focusTask.description && (
                  <p className={`text-xs mt-1 line-clamp-1 ${isLight ? 'text-gray-400' : 'text-white/35'}`}>
                    {focusTask.description}
                  </p>
                )}
                <div className="flex items-center gap-2 mt-2">
                  <span className={`text-[10px] font-semibold ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                    {focusTask.estimatedMinutes || 30}min
                  </span>
                  {focusTask.subtasks.length > 0 && (
                    <span className={`text-[10px] font-semibold ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                      {focusTask.subtasks.filter(s => s.completed).length}/{focusTask.subtasks.length} subtasks
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => onNavigateToView('tasks')}
                className="shrink-0 w-10 h-10 rounded-full bg-[#c6a667] flex items-center justify-center text-[#14120e] hover:bg-[#d0b078] active:scale-95 transition-all"
              >
                <Play className="w-4 h-4 ml-0.5" fill="currentColor" />
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* Weekly Progress Dots */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.28 }}
        className={`rounded-2xl p-4 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
            This Week
          </h3>
          <span className={`text-[10px] font-medium ${isLight ? 'text-gray-400' : 'text-white/25'}`}>
            {weeklyDots.filter(d => d.count > 0).length}/7 active days
          </span>
        </div>
        <div className="flex items-end justify-between gap-2">
          {weeklyDots.map((dot) => {
            const maxCount = Math.max(...weeklyDots.map(d => d.count), 1);
            const height = dot.count > 0 ? Math.max(16, (dot.count / maxCount) * 44) : 4;
            return (
              <div key={dot.date} className="flex flex-col items-center gap-2 flex-1">
                <div
                  className={`w-full max-w-[20px] rounded-full transition-all ${
                    dot.count > 0
                      ? 'bg-[#c6a667]'
                      : isLight ? 'bg-black/[0.06]' : 'bg-white/[0.07]'
                  }`}
                  style={{ height: `${height}px` }}
                />
                <span className={`text-[9px] font-medium uppercase tracking-wider ${dot.isToday ? (isLight ? 'text-gray-900' : 'text-white') : isLight ? 'text-gray-400' : 'text-white/25'}`}>
                  {dot.label}
                </span>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* Daily Tip */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.3 }}
        className={`rounded-2xl p-4 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
      >
        <div className="flex items-start gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
            isLight ? 'bg-black/[0.04]' : 'bg-white/[0.04]'
          }`}>
            <Lightbulb className={`w-4 h-4 ${isLight ? 'text-gray-500' : 'text-white/40'}`} />
          </div>
          <div className="flex-1 min-w-0">
            <p className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
              {dailyTip.icon} {dailyTip.title}
            </p>
            <p className={`text-xs mt-1.5 leading-relaxed ${isLight ? 'text-gray-600' : 'text-white/50'}`}>
              {dailyTip.tip}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Upcoming Tasks */}
      {upcomingTasks.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.32 }}
          className={`rounded-2xl p-4 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Clock className={`w-3.5 h-3.5 ${isLight ? 'text-gray-400' : 'text-white/30'}`} />
              <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                Upcoming
              </h3>
            </div>
            <button
              onClick={() => onNavigateToView('tasks')}
              className={`text-[10px] font-medium ${isLight ? 'text-gray-400 hover:text-gray-600' : 'text-white/30 hover:text-white/50'}`}
            >
              View All →
            </button>
          </div>
          <div className="space-y-1.5">
            {upcomingTasks.map((task) => {
              const isToday = task.dueDate.slice(0, 10) === today;
              const isTomorrow = task.dueDate.slice(0, 10) === new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
              const relativeDate = isToday ? 'Today' : isTomorrow ? 'Tomorrow' :
                new Date(task.dueDate).toLocaleDateString('en', { weekday: 'short' });
              const pc = PRIORITY_COLORS[task.priority];

              return (
                <div
                  key={task.id}
                  className={`flex items-center gap-3 p-2.5 rounded-xl transition-all group ${
                    isLight ? 'hover:bg-gray-50' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${pc.bg}`} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-medium truncate ${isLight ? 'text-gray-800' : 'text-white/80'}`}>
                      {task.title}
                    </p>
                  </div>
                  <span className={`text-[10px] font-semibold shrink-0 ${
                    isToday ? (isLight ? 'text-[#7a6233]' : 'text-[#c6a667]') : isLight ? 'text-gray-400' : 'text-white/25'
                  }`}>
                    {relativeDate}
                  </span>
                  <ChevronRight className={`w-3 h-3 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ${isLight ? 'text-gray-300' : 'text-white/20'}`} />
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Fitness Quick Card */}
      {fitnessEntries.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.35 }}
          className={`rounded-2xl p-4 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Flame className={`w-3.5 h-3.5 ${isLight ? 'text-gray-400' : 'text-white/30'}`} />
              <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                Fitness
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {streak > 0 && (
                <span className="text-[10px] font-semibold text-[#c6a667]">🔥 {streak}d streak</span>
              )}
              <span className={`text-[10px] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                {thisWeekWorkouts}/{weeklyGoal} this week
              </span>
            </div>
          </div>

          <div className="mb-3">
            <div className={`h-1 rounded-full overflow-hidden ${isLight ? 'bg-black/[0.06]' : 'bg-white/[0.07]'}`}>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, (thisWeekWorkouts / weeklyGoal) * 100)}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
                className="h-full rounded-full bg-[#c6a667]"
              />
            </div>
          </div>

          {fitnessEntries[0] && (
            <div
              onClick={() => onSelectWorkout(fitnessEntries[0].id)}
              className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all ${
                isLight ? 'bg-gray-50 hover:bg-gray-100' : 'bg-white/[0.02] hover:bg-white/[0.04]'
              }`}
            >
              <span className="text-xl">{MUSCLE_GROUP_ICONS[fitnessEntries[0].muscleGroup]}</span>
              <div className="flex-1 min-w-0">
                <p className={`text-xs font-medium ${isLight ? 'text-gray-800' : 'text-white/80'}`}>
                  {fitnessEntries[0].exerciseName}
                </p>
                <p className={`text-[10px] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                  {fitnessEntries[0].sets.filter(s => s.completed).length} sets · {new Date(fitnessEntries[0].date).toLocaleDateString('en', { month: 'short', day: 'numeric' })}
                </p>
              </div>
              {fitnessEntries[0].mood && (
                <span className="text-lg">{MOOD_EMOJI[fitnessEntries[0].mood]}</span>
              )}
              <ChevronRight className={`w-4 h-4 ${isLight ? 'text-gray-300' : 'text-white/20'}`} />
            </div>
          )}
        </motion.div>
      )}

      {/* Task Completion Celebration Toast */}
      <AnimatePresence>
        {celebrateTask && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-[#191817] border border-[#c6a667]/30 text-[#f5f2ec] font-medium text-xs shadow-xl flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            Task completed! 🎉
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Note (FAB) */}
      <div className="fixed bottom-24 right-5 z-[55] sm:hidden">
        <button
          onClick={() => setShowQuickNote(!showQuickNote)}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 ${
            showQuickNote
              ? 'bg-[#c24b3e] text-white'
              : 'bg-[#c6a667] text-[#14120e] hover:bg-[#d0b078]'
          }`}
        >
          {showQuickNote ? <X className="w-5 h-5" /> : <StickyNote className="w-5 h-5" />}
        </button>
      </div>

      <AnimatePresence>
        {showQuickNote && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className={`fixed bottom-38 right-5 left-5 z-[55] p-4 rounded-2xl shadow-xl sm:hidden ${
              isLight ? 'bg-white border border-black/[0.06]' : 'bg-[#191817] border border-white/[0.08]'
            }`}
          >
            <p className={`text-[10px] font-semibold uppercase tracking-[0.14em] mb-2 ${isLight ? 'text-gray-400' : 'text-white/35'}`}>Quick Note</p>
            <textarea
              value={quickNoteText}
              onChange={(e) => setQuickNoteText(e.target.value)}
              placeholder="Jot something down..."
              rows={3}
              className={`w-full text-xs p-2.5 rounded-xl border resize-none focus:outline-none focus:ring-2 focus:ring-[#c6a667]/30 ${
                isLight ? 'bg-gray-50 border-gray-200 text-gray-900' : 'bg-white/5 border-white/10 text-white'
              }`}
            />
            <button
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
              className="mt-2 w-full py-2 rounded-xl bg-[#c6a667] text-[#14120e] text-xs font-semibold hover:bg-[#d0b078] active:scale-95 transition-all"
            >
              Save Note
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Recent Activity */}
      {recentCompleted.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.38 }}
          className={`rounded-2xl p-4 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className={`w-3.5 h-3.5 ${isLight ? 'text-gray-400' : 'text-white/30'}`} />
              <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                Recently Done
              </h3>
            </div>
          </div>
          <div className="space-y-1">
            {recentCompleted.map((task) => (
              <div
                key={task.id}
                className={`flex items-center gap-3 p-2 rounded-lg ${isLight ? 'hover:bg-gray-50' : 'hover:bg-white/[0.02]'}`}
              >
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]/70'}`} />
                <p className={`text-xs font-medium flex-1 truncate line-through ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                  {task.title}
                </p>
                <span className={`text-[9px] font-medium shrink-0 ${isLight ? 'text-gray-300' : 'text-white/15'}`}>
                  {task.completedAt ? new Date(task.completedAt).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' }) : ''}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Streak & Achievements Summary */}
      {completedTasks.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.4 }}
          className={`rounded-2xl p-4 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
        >
          <div className="flex items-center gap-2 mb-4">
            <Trophy className="w-3.5 h-3.5 text-[#c6a667]" />
            <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
              Your Stats
            </h3>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className={`text-center py-4 rounded-xl ${isLight ? 'bg-black/[0.02]' : 'bg-white/[0.03]'}`}>
              <p className={`text-xl font-heading font-normal ${isLight ? 'text-gray-900' : 'text-white'}`}>{completedTasks.length}</p>
              <p className={`text-[9px] font-semibold uppercase tracking-[0.1em] mt-1 ${isLight ? 'text-gray-400' : 'text-white/30'}`}>Total Done</p>
            </div>
            <div className={`text-center py-4 rounded-xl ${isLight ? 'bg-black/[0.02]' : 'bg-white/[0.03]'}`}>
              <p className={`text-xl font-heading font-normal ${isLight ? 'text-gray-900' : 'text-white'}`}>{streak}</p>
              <p className={`text-[9px] font-semibold uppercase tracking-[0.1em] mt-1 ${isLight ? 'text-gray-400' : 'text-white/30'}`}>Day Streak</p>
            </div>
            <div className={`text-center py-4 rounded-xl ${isLight ? 'bg-black/[0.02]' : 'bg-white/[0.03]'}`}>
              <p className={`text-xl font-heading font-normal ${isLight ? 'text-gray-900' : 'text-white'}`}>{totalWorkoutsLogged}</p>
              <p className={`text-[9px] font-semibold uppercase tracking-[0.1em] mt-1 ${isLight ? 'text-gray-400' : 'text-white/30'}`}>Workouts</p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Empty State */}
      {tasks.length === 0 && fitnessEntries.length === 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className={`text-center py-16 rounded-3xl ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
        >
          <img src="/logo1.jpg" alt="DoIT" className="w-14 h-14 rounded-2xl object-cover mx-auto mb-4" />
          <p className={`text-lg font-heading font-medium ${isLight ? 'text-gray-900' : 'text-white'}`}>Welcome to DoIT</p>
          <p className={`text-xs mt-2 max-w-[240px] mx-auto leading-relaxed ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
            Your personal task & fitness command center. Start by creating your first task.
          </p>
          <button
            onClick={onNewTask}
            className="mt-6 px-6 py-2.5 rounded-full bg-[#c6a667] text-[#14120e] font-semibold text-xs hover:bg-[#d0b078] active:scale-95 transition-all"
          >
            Create First Task
          </button>
        </motion.div>
      )}
    </div>
  );
};
