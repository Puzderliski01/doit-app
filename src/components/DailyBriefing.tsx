import React, { useState, useEffect, useMemo } from 'react';
import { Task, UserProfile, FitnessStats } from '../types';
import { Sun, CloudSun, Moon, Coffee, AlertTriangle, CheckCircle, Clock, Flame, Target, Sparkles, Zap } from 'lucide-react';
import { isOverdue, isDueToday, isDueThisWeek } from '../utils/dateHelpers';
import { aiGenerateBriefing, isAIConfigured, DailyBriefing as AIBriefing } from '../utils/ai';

interface DailyBriefingProps {
  theme: 'dark' | 'light';
  tasks: Task[];
  userProfile: UserProfile;
  fitnessStats?: FitnessStats;
}

interface BriefingItem {
  icon: React.ReactNode;
  text: string;
  color: string;
}

export const DailyBriefing: React.FC<DailyBriefingProps> = ({
  theme,
  tasks,
  userProfile,
  fitnessStats,
}) => {
  const isLight = theme === 'light';
  const [aiResult, setAiResult] = useState<AIBriefing | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Try AI briefing on mount
  useEffect(() => {
    if (!isAIConfigured()) return;
    setAiLoading(true);
    aiGenerateBriefing(tasks, fitnessStats || userProfile.fitnessStats, userProfile.language || 'en')
      .then(setAiResult)
      .catch(() => {})
      .finally(() => setAiLoading(false));
  }, [tasks, fitnessStats, userProfile.language]);

  // Fallback to rule-based briefing
  const fallbackBriefing = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    const items: BriefingItem[] = [];

    if (hour < 12) {
      items.push({ icon: <Sun className="w-4 h-4" />, text: 'Good morning! Here\'s your day at a glance.', color: '#c6a667' });
    } else if (hour < 17) {
      items.push({ icon: <CloudSun className="w-4 h-4" />, text: 'Good afternoon! Here\'s where you stand.', color: '#c6a667' });
    } else {
      items.push({ icon: <Moon className="w-4 h-4" />, text: 'Good evening! Let\'s wrap up strong.', color: '#6e8ca0' });
    }

    const overdue = tasks.filter((t) => isOverdue(t.dueDate, t.completed));
    const dueToday = tasks.filter((t) => isDueToday(t.dueDate) && !t.completed);

    if (overdue.length > 0) {
      items.push({ icon: <AlertTriangle className="w-4 h-4" />, text: `${overdue.length} overdue task${overdue.length !== 1 ? 's' : ''} need your attention!`, color: '#c24b3e' });
    }

    if (dueToday.length > 0) {
      const urgentToday = dueToday.filter((t) => t.priority === 'urgent' || t.priority === 'high');
      if (urgentToday.length > 0) {
        items.push({ icon: <Flame className="w-4 h-4" />, text: `${urgentToday.length} high-priority task${urgentToday.length !== 1 ? 's' : ''} due today.`, color: '#c6a667' });
      } else {
        items.push({ icon: <Clock className="w-4 h-4" />, text: `${dueToday.length} task${dueToday.length !== 1 ? 's' : ''} due today.`, color: '#6e8ca0' });
      }
    } else if (overdue.length === 0) {
      items.push({ icon: <CheckCircle className="w-4 h-4" />, text: 'No tasks due today. Great planning!', color: '#7f9c78' });
    }

    const completedToday = tasks.filter((t) => t.completed && t.completedAt && new Date(t.completedAt).toDateString() === now.toDateString());
    if (completedToday.length >= 5) {
      items.push({ icon: <Sparkles className="w-4 h-4" />, text: `Amazing! You've already completed ${completedToday.length} tasks today.`, color: '#7f9c78' });
    } else if (completedToday.length > 0) {
      items.push({ icon: <Coffee className="w-4 h-4" />, text: `${completedToday.length} task${completedToday.length !== 1 ? 's' : ''} done today. Keep the momentum!`, color: '#6e8ca0' });
    }

    if (userProfile.fitnessStats?.currentStreak && userProfile.fitnessStats.currentStreak > 1) {
      items.push({ icon: <Flame className="w-4 h-4" />, text: `${userProfile.fitnessStats.currentStreak}-day fitness streak. Don't break it!`, color: '#c6a667' });
    }

    if (items.length === 1) {
      items.push({ icon: <Coffee className="w-4 h-4" />, text: 'All clear! Time to tackle new challenges.', color: '#7f9c78' });
    }

    return items;
  }, [tasks, userProfile]);

  const displayItems = useMemo(() => {
    if (aiResult) {
      const items: BriefingItem[] = [
        { icon: <Zap className="w-4 h-4" />, text: aiResult.summary, color: '#7d7296' },
        ...aiResult.priorities.map((p) => ({ icon: <Target className="w-4 h-4" />, text: `Priority: ${p}`, color: '#c6a667' })),
        ...aiResult.tips.map((tip) => ({ icon: <Sparkles className="w-4 h-4" />, text: tip, color: '#7f9c78' })),
        { icon: <Flame className="w-4 h-4" />, text: aiResult.motivationalMessage, color: '#c6a667' },
      ];
      return items;
    }
    return fallbackBriefing;
  }, [aiResult, fallbackBriefing]);

  return (
    <div className={`rounded-2xl border overflow-hidden liquid-glass-card ${isLight ? 'border-stone-200' : 'border-white/10'}`}>
      <div className={`px-4 py-3 border-b flex items-center gap-2 ${isLight ? 'border-stone-100' : 'border-white/5'}`}>
        {isAIConfigured() ? <Zap className="w-4 h-4 text-purple-500" /> : <Sparkles className={`w-4 h-4 ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'}`} />}
        <h3 className={`text-xs font-bold uppercase tracking-widest ${isLight ? 'text-stone-500' : 'text-white/50'}`}>
          Daily Briefing {isAIConfigured() ? '(AI)' : ''}
        </h3>
        {aiLoading && <div className="w-3 h-3 border-2 border-purple-500 border-t-transparent rounded-full animate-spin ml-auto" />}
      </div>
      <div className="p-4 space-y-3">
        {displayItems.map((item, i) => (
          <div key={i} className="flex items-start gap-3">
            <div className="mt-0.5 shrink-0" style={{ color: item.color }}>
              {item.icon}
            </div>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-stone-700' : 'text-white/70'}`}>
              {item.text}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
