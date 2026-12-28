import React, { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, Dumbbell, Home, RotateCcw, Sparkles } from 'lucide-react';
import type { FitnessEntry, Task } from '../types';
import { useHouse } from '../house/store';
import {
  WEEKLY_QUESTION_CHIPS,
  answerWeeklyQuestion,
  computeWeeklyInsights,
  type WeeklyInsights,
} from '../features/ai/weeklyInsights';
import { aiAnswerWeeklyInsights, isAIConfigured } from '../utils/ai';
import { haptic } from '../utils/haptics';
import { usePlan } from '../features/billing/usePlan';
import { AI_PRO_NOTICE } from '../features/billing/plan';
import { trackAction } from '../features/analytics/useAnalytics';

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
      setNotice(AI_PRO_NOTICE);
      return;
    }
    setLoading(true);
    try {
      const aiText = await aiAnswerWeeklyInsights(q, insights);
      setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, text: aiText, source: 'ai' } : m)));
      setNotice('AI odgovor');
      trackAction('ai_used');
    } catch {
      setNotice('AI nije odgovorio — lokalni odgovor');
    } finally {
      setLoading(false);
    }
  };

  const t = insights.tasks;
  const h = insights.house;
  const f = insights.fitness;

  const stats: { label: string; value: string; sub: string; icon: React.ReactNode }[] = [
    {
      label: 'Zadaci',
      value: `${t.completed}`,
      sub: t.bestDay ? `najbolji: ${t.bestDay.label}` : `${t.overdue} kasni`,
      icon: <BarChart3 className="h-3.5 w-3.5" />,
    },
    {
      label: 'Kuća',
      value: h ? `${h.done}/${h.assigned}` : '—',
      sub: h ? (h.missed > 0 ? `${h.missed} propušteno` : `${h.open} otvoreno`) : 'nije povezana',
      icon: <Home className="h-3.5 w-3.5" />,
    },
    {
      label: 'Trening',
      value: `${f.workouts}`,
      sub: f.workouts > 0 ? `${f.volume} ${f.volumeUnit}` : 'ove nedelje',
      icon: <Dumbbell className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <section
      data-testid="weekly-insights-card"
      className={`rounded-2xl p-4 ${isLight ? 'bg-white border border-black/[0.04]' : 'bg-white/[0.02] border border-white/[0.05]'}`}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className={`h-3.5 w-3.5 ${isLight ? 'text-gray-400' : 'text-white/30'}`} />
          <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
            Nedeljni uvidi
          </h3>
        </div>
        <span className={`text-[10px] ${isLight ? 'text-gray-400' : 'text-white/25'}`}>
          {insights.period.start} – {insights.period.end}
        </span>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={`rounded-xl p-2.5 ${isLight ? 'bg-black/[0.02]' : 'bg-white/[0.03]'}`}
          >
            <div className={`mb-1 flex items-center gap-1 ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
              {stat.icon}
              <span className="text-[9px] font-semibold uppercase tracking-wider">{stat.label}</span>
            </div>
            <p className={`text-lg leading-none font-heading ${isLight ? 'text-gray-900' : 'text-white'}`}>
              {stat.value}
            </p>
            <p className={`mt-1 text-[9px] truncate ${isLight ? 'text-gray-400' : 'text-white/25'}`}>{stat.sub}</p>
          </div>
        ))}
      </div>

      <p className={`mb-3 text-xs leading-relaxed ${isLight ? 'text-gray-500' : 'text-white/40'}`}>
        {insights.headline}. Pitaj šta te zanima ove nedelje.
      </p>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {WEEKLY_QUESTION_CHIPS.map((chip) => (
          <button
            key={chip.label}
            onClick={() => ask(chip.label)}
            disabled={loading}
            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition active:scale-95 disabled:opacity-50 ${
              isLight
                ? 'bg-[#c6a667]/12 text-[#7a6233] hover:bg-[#c6a667]/20'
                : 'bg-[#c6a667]/15 text-[#c6a667] hover:bg-[#c6a667]/25'
            }`}
          >
            {chip.label}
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
                    isLight ? 'bg-stone-100 text-stone-700' : 'bg-white/[0.05] text-white/70'
                  }`}
                >
                  <p className="text-[11px] leading-relaxed">{m.text}</p>
                  <p className={`mt-1 text-[9px] uppercase tracking-wider ${isLight ? 'text-stone-400' : 'text-white/25'}`}>
                    {m.source === 'ai' ? 'AI' : 'lokalno'}
                  </p>
                </div>
              </div>
            ),
          )}
          {loading && (
            <p className={`flex items-center gap-1.5 text-[10px] ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
              <RotateCcw className="h-3 w-3 animate-spin" /> AI piše odgovor…
            </p>
          )}
          {notice && (
            <p className={`text-[10px] ${isLight ? 'text-gray-400' : 'text-white/25'}`}>{notice}</p>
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
          placeholder="Pitaj: Kako mi je prošla nedelja?"
          className={`min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#c6a667]/30 ${
            isLight
              ? 'border-stone-200 bg-stone-50 text-stone-900 placeholder:text-stone-400'
              : 'border-white/10 bg-white/[0.03] text-white placeholder:text-white/25'
          }`}
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="flex shrink-0 items-center gap-1 rounded-xl bg-[#c6a667] px-3 py-2 text-[11px] font-semibold text-[#14120e] transition hover:bg-[#d0b078] active:scale-95 disabled:opacity-45"
        >
          Pitaj
          <ArrowRight className="h-3 w-3" />
        </button>
      </form>
    </section>
  );
};
