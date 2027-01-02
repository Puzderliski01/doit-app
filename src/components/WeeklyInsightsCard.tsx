import React, { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, Dumbbell, Home, RotateCcw, Sparkles } from 'lucide-react';
import type { FitnessEntry, Task } from '../types';
import { useHouse } from '../house/store';
import {
  WEEKLY_QUESTION_CHIPS,
  answerWeeklyQuestion,
  computeWeeklyInsights,
  type WeeklyInsights,
  type WeeklyQuestionIntent,
} from '../features/ai/weeklyInsights';
import { aiAnswerWeeklyInsights, isAIConfigured } from '../utils/ai';
import { haptic } from '../utils/haptics';
import { usePlan } from '../features/billing/usePlan';
import { AI_PRO_NOTICE } from '../features/billing/plan';
import { trackAction } from '../features/analytics/useAnalytics';
import { getLocale, pickText } from '../i18n';

interface WeeklyInsightsCardProps {
  theme: 'dark' | 'light';
  tasks: Task[];
  fitnessEntries?: FitnessEntry[];
}

interface ChatMessage {
  id: number;
  role: 'user' | 'bot';
  text: string;
  source?: 'local' | 'ai';
}

const CHIP_LABELS_EN: Record<WeeklyQuestionIntent, string> = {
  summary: 'How did my week go?',
  tasks: 'How many tasks?',
  overdue: 'What is overdue?',
  house: 'How is the house going?',
  fitness: 'Workouts?',
  best_day: 'Best day?',
  comparison: 'Compare to last week',
  rate: 'Completion rate?',
};

export const WeeklyInsightsCard: React.FC<WeeklyInsightsCardProps> = ({ theme, tasks, fitnessEntries = [] }) => {
  const isLight = theme === 'light';
  const { s } = useHouse();
  const { isPro } = usePlan();
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const nextId = React.useRef(1);

  const insights: WeeklyInsights = useMemo(
    () => computeWeeklyInsights({ tasks, house: s, fitnessEntries, now: new Date() }),
    [tasks, s, fitnessEntries],
  );

  const formatDay = (dateKey: string, fallback: string): string => {
    const d = new Date(`${dateKey}T12:00:00`);
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' });
  };

  const ask = async (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    haptic.lightTap();
    setQuestion('');
    setNotice(null);
    const local = answerWeeklyQuestion(q, insights);
    const userId = nextId.current++;
    const botId = nextId.current++;
    setMessages((prev) => [
      ...prev,
      { id: userId, role: 'user', text: q },
      { id: botId, role: 'bot', text: local.text, source: 'local' },
    ]);

    if (!isAIConfigured()) return;
    if (!isPro) {
      setNotice(pickText(AI_PRO_NOTICE, 'AI is part of the Pro plan — showing the local result.'));
      return;
    }
    setLoading(true);
    try {
      const aiText = await aiAnswerWeeklyInsights(q, insights);
      setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, text: aiText, source: 'ai' } : m)));
      setNotice(pickText('AI odgovor', 'AI answer'));
      trackAction('ai_used');
    } catch {
      setNotice(pickText('AI nije odgovorio — lokalni odgovor', 'AI did not respond — local answer'));
    } finally {
      setLoading(false);
    }
  };

  const ts = insights.tasks;
  const h = insights.house;
  const f = insights.fitness;
  const bestDayLabel = ts.bestDay ? formatDay(ts.bestDay.date, ts.bestDay.label) : '';

  const stats: { label: string; value: string; sub: string; icon: React.ReactNode }[] = [
    {
      label: pickText('Zadaci', 'Tasks'),
      value: `${ts.completed}`,
      sub: ts.bestDay
        ? pickText(`najbolji: ${bestDayLabel}`, `best: ${bestDayLabel}`)
        : pickText(`${ts.overdue} kasni`, `${ts.overdue} overdue`),
      icon: <BarChart3 className="h-3.5 w-3.5" />,
    },
    {
      label: pickText('Kuća', 'House'),
      value: h ? `${h.done}/${h.assigned}` : '—',
      sub: h
        ? h.missed > 0
          ? pickText(`${h.missed} propušteno`, `${h.missed} missed`)
          : pickText(`${h.open} otvoreno`, `${h.open} open`)
        : pickText('nije povezana', 'not linked'),
      icon: <Home className="h-3.5 w-3.5" />,
    },
    {
      label: pickText('Trening', 'Fitness'),
      value: `${f.workouts}`,
      sub: f.workouts > 0 ? `${f.volume} ${f.volumeUnit}` : pickText('ove nedelje', 'this week'),
      icon: <Dumbbell className="h-3.5 w-3.5" />,
    },
  ];

  const periodLabel = `${formatDay(insights.period.start, insights.period.start)} – ${formatDay(insights.period.end, insights.period.end)}`;

  return (
    <section
      data-testid="weekly-insights-card"
      className={`rounded-2xl p-4 border ${isLight ? 'bg-white border-black/[0.05]' : 'bg-white/[0.02] border-white/[0.06]'}`}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className={`h-3.5 w-3.5 ${isLight ? 'text-stone-400' : 'text-white/35'}`} />
          <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
            {pickText('Nedeljni uvidi', 'Weekly Insights')}
          </h3>
        </div>
        <span className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
          {periodLabel}
        </span>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={`rounded-xl p-2.5 ${isLight ? 'bg-black/[0.025]' : 'bg-white/[0.03]'}`}
          >
            <div className={`mb-1 flex items-center gap-1 ${isLight ? 'text-stone-400' : 'text-white/35'}`}>
              {stat.icon}
              <span className="text-[9px] font-semibold uppercase tracking-wider">{stat.label}</span>
            </div>
            <p className={`text-lg leading-none font-heading ${isLight ? 'text-[#1a1917]' : 'text-[#f5f2ec]'}`}>
              {stat.value}
            </p>
            <p className={`mt-1 text-[9px] truncate ${isLight ? 'text-stone-500' : 'text-white/35'}`}>{stat.sub}</p>
          </div>
        ))}
      </div>

      <p className={`mb-3 text-xs leading-relaxed ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
        {pickText(
          `${insights.headline}. Pitaj šta te zanima ove nedelje.`,
          'Ask anything about your week.',
        )}
      </p>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {WEEKLY_QUESTION_CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={() => ask(chip.label)}
            disabled={loading}
            className={`rounded-full px-2.5 py-1 min-h-8 text-[10px] font-semibold transition active:scale-95 disabled:opacity-50 ${
              isLight
                ? 'bg-[#c6a667]/12 text-[#7a6233] hover:bg-[#c6a667]/20'
                : 'bg-[#c6a667]/15 text-[#c6a667] hover:bg-[#c6a667]/25'
            }`}
          >
            {pickText(chip.label, CHIP_LABELS_EN[chip.intent] || chip.label)}
          </button>
        ))}
      </div>

      {messages.length > 0 && (
        <div className="mb-3 space-y-2">
          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-[#c6a667] px-3 py-2 text-[11px] font-medium text-[#14120e]">
                  {m.text}
                </p>
              </div>
            ) : (
              <div key={m.id} className="flex justify-start">
                <div
                  className={`max-w-[90%] rounded-2xl rounded-bl-md px-3 py-2 ${
                    isLight ? 'bg-black/[0.035] text-stone-700' : 'bg-white/[0.05] text-white/70'
                  }`}
                >
                  <p className="text-[11px] leading-relaxed">{m.text}</p>
                  <p className={`mt-1 text-[9px] uppercase tracking-wider ${isLight ? 'text-stone-400' : 'text-white/25'}`}>
                    {m.source === 'ai' ? 'AI' : pickText('lokalno', 'local')}
                  </p>
                </div>
              </div>
            ),
          )}
          {loading && (
            <p className={`flex items-center gap-1.5 text-[10px] ${isLight ? 'text-stone-400' : 'text-white/35'}`}>
              <RotateCcw className="h-3 w-3 animate-spin" />
              {pickText('AI piše odgovor…', 'AI is writing an answer…')}
            </p>
          )}
          {notice && (
            <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>{notice}</p>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex items-center gap-2"
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={pickText('Pitaj: Kako mi je prošla nedelja?', 'Ask: How did my week go?')}
          className={`${isLight ? 'input-light' : 'input-dark'} min-w-0 flex-1 min-h-10 text-xs`}
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="flex shrink-0 items-center gap-1 rounded-xl bg-[#c6a667] px-3.5 min-h-10 text-[11px] font-semibold text-[#14120e] transition hover:bg-[#d0b078] active:scale-95 disabled:opacity-45"
        >
          {pickText('Pitaj', 'Ask')}
          <ArrowRight className="h-3 w-3" />
        </button>
      </form>
    </section>
  );
};
