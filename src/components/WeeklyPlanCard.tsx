import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, RotateCcw, Sparkles } from 'lucide-react';
import type { Task } from '../types';
import { useHouse } from '../house/store';
import {
  buildLocalWeeklyPlan,
  buildWeeklyPlanDueUpdates,
  type WeeklyPlanProposal,
} from '../features/ai/weeklyPlan';
import { aiGenerateWeeklyPlan, isAIConfigured } from '../utils/ai';
import { haptic } from '../utils/haptics';
import { usePlan } from '../features/billing/usePlan';
import { AI_PRO_NOTICE } from '../features/billing/plan';
import { trackAction } from '../features/analytics/useAnalytics';
import { getLocale, pickText } from '../i18n';

interface WeeklyPlanCardProps {
  theme: 'dark' | 'light';
  tasks: Task[];
  onApplyUpdates?: (updates: { taskId: string; dueDate: string }[]) => void;
}

const PRIORITY_DOT: Record<string, string> = {
  urgent: 'bg-[#c24b3e]',
  high: 'bg-[#c6a667]',
  medium: 'bg-[#6e8ca0]',
  low: 'bg-[#7f9c78]',
};

export const WeeklyPlanCard: React.FC<WeeklyPlanCardProps> = ({ theme, tasks, onApplyUpdates }) => {
  const isLight = theme === 'light';
  const { s } = useHouse();
  const { isPro } = usePlan();
  const [proposal, setProposal] = useState<WeeklyPlanProposal | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [appliedCount, setAppliedCount] = useState<number | null>(null);

  const todayKey = useMemo(() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  }, []);

  const updates = useMemo(
    () => (proposal && onApplyUpdates ? buildWeeklyPlanDueUpdates(proposal, tasks) : []),
    [proposal, tasks, onApplyUpdates],
  );

  const handleGenerate = async () => {
    if (loading) return;
    haptic.lightTap();
    setLoading(true);
    setError(null);
    setNotice(null);
    setAppliedCount(null);
    const input = { tasks, house: s, now: new Date() };
    try {
      if (isAIConfigured() && isPro) {
        try {
          const aiProposal = await aiGenerateWeeklyPlan(input);
          setProposal(aiProposal);
          setNotice(pickText('AI predlog spreman', 'AI proposal ready'));
          trackAction('ai_used');
        } catch {
          setProposal(buildLocalWeeklyPlan(input));
          setNotice(pickText('AI nije odgovorio — lokalni predlog', 'AI did not respond — local proposal'));
        }
      } else if (isAIConfigured() && !isPro) {
        setProposal(buildLocalWeeklyPlan(input));
        setNotice(pickText(AI_PRO_NOTICE, 'AI is part of the Pro plan — showing the local result.'));
      } else {
        setProposal(buildLocalWeeklyPlan(input));
        setNotice(pickText('Lokalni predlog (AI ključ nije podešen)', 'Local proposal (AI key not configured)'));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : pickText('Greška pri izradi plana', 'Failed to build the plan'));
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (!onApplyUpdates || updates.length === 0) return;
    haptic.mediumClick();
    onApplyUpdates(updates);
    setAppliedCount(updates.length);
  };

  const formatDayLabel = (dateKey: string, fallback: string): string => {
    const d = new Date(`${dateKey}T12:00:00`);
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString(getLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
  };

  const appliedLabel = appliedCount === null
    ? ''
    : pickText(
        `Primenjeno: ${appliedCount} ${appliedCount === 1 ? 'zadatak' : 'zadataka'}`,
        `Applied: ${appliedCount} ${appliedCount === 1 ? 'task' : 'tasks'}`,
      );

  return (
    <section
      data-testid="weekly-plan-card"
      className={`rounded-2xl p-4 border ${isLight ? 'bg-white border-black/[0.05]' : 'bg-white/[0.02] border-white/[0.06]'}`}
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <Calendar className={`w-3.5 h-3.5 ${isLight ? 'text-stone-400' : 'text-white/35'}`} />
          <h3 className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
            {pickText('Nedeljni plan', 'Weekly Plan')}
          </h3>
        </div>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className={`flex items-center gap-1.5 px-3 py-1.5 min-h-8 rounded-full text-[11px] font-semibold transition-all active:scale-95 disabled:opacity-50 ${
            isLight ? 'bg-[#c6a667]/15 text-[#7a6233] hover:bg-[#c6a667]/25' : 'bg-[#c6a667]/15 text-[#c6a667] hover:bg-[#c6a667]/25'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          {loading
            ? pickText('Pravim plan…', 'Building plan…')
            : proposal
              ? pickText('Novi predlog', 'New proposal')
              : pickText('Predloži plan', 'Suggest plan')}
        </button>
      </div>

      {!proposal && !loading && (
        <p className={`text-xs leading-relaxed ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
          {pickText(
            'Predlog rasporeda za narednih 7 dana na osnovu rokova, istorije završavanja i tvojih kućnih smena.',
            'A proposed schedule for the next 7 days based on deadlines, completion history and your home shifts.',
          )}
        </p>
      )}

      {proposal && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className={`text-[10px] font-medium ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
              {notice}
            </p>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wider ${
                proposal.source === 'ai'
                  ? isLight ? 'bg-[#c6a667]/15 text-[#7a6233]' : 'bg-[#c6a667]/15 text-[#c6a667]'
                  : isLight ? 'bg-black/[0.04] text-stone-500' : 'bg-white/[0.06] text-white/40'
              }`}
            >
              {proposal.source === 'ai' ? 'AI' : pickText('lokalno', 'local')}
            </span>
          </div>
          {proposal.summary && (
            <p className={`text-xs leading-relaxed ${isLight ? 'text-stone-700' : 'text-white/65'}`}>
              {proposal.summary}
            </p>
          )}
          <div className="space-y-1.5">
            {proposal.days.map((day) => {
              const isToday = day.date === todayKey;
              return (
                <div
                  key={day.date}
                  className={`rounded-xl p-2.5 ${
                    isToday
                      ? isLight ? 'bg-[#c6a667]/[0.08] border border-[#c6a667]/25' : 'bg-[#c6a667]/[0.06] border border-[#c6a667]/20'
                      : isLight ? 'bg-black/[0.02]' : 'bg-white/[0.02]'
                  }`}
                >
                  <p className={`text-[10px] font-semibold uppercase tracking-wider mb-1.5 ${isToday ? (isLight ? 'text-[#7a6233]' : 'text-[#c6a667]') : isLight ? 'text-stone-500' : 'text-white/40'}`}>
                    {formatDayLabel(day.date, day.label)}{isToday ? pickText(' · danas', ' · today') : ''}
                  </p>
                  {day.items.length === 0 ? (
                    <p className={`text-[11px] ${isLight ? 'text-stone-400' : 'text-white/25'}`}>
                      {pickText('Slobodan dan', 'Free day')}
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {day.items.map((item) => (
                        <li key={`${item.kind}:${item.refId}`} className="flex items-center gap-2">
                          {item.kind === 'house' ? (
                            <span className="text-[10px]">🏠</span>
                          ) : (
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PRIORITY_DOT[item.priority || 'medium']}`} />
                          )}
                          <span className={`text-[11px] flex-1 truncate ${isLight ? 'text-stone-700' : 'text-white/70'}`}>
                            {item.title}
                          </span>
                          {item.startTime ? (
                            <span className={`text-[9px] shrink-0 ${isLight ? 'text-stone-500' : 'text-white/35'}`}>{item.startTime}</span>
                          ) : item.minutes ? (
                            <span className={`flex items-center gap-0.5 text-[9px] shrink-0 ${isLight ? 'text-stone-500' : 'text-white/30'}`}>
                              <Clock className="w-2.5 h-2.5" />{pickText(`${item.minutes} min`, `${item.minutes}m`)}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          {onApplyUpdates && (
            <div className="pt-1 flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleApply}
                disabled={updates.length === 0}
                className={`flex items-center gap-1.5 px-4 py-2 min-h-9 rounded-full text-[11px] font-semibold transition-all active:scale-95 disabled:opacity-45 ${
                  isLight ? 'bg-[#c6a667] text-[#14120e] hover:bg-[#d0b078]' : 'bg-[#c6a667] text-[#14120e] hover:bg-[#d0b078]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {updates.length > 0
                  ? pickText(`Primeni plan (${updates.length})`, `Apply plan (${updates.length})`)
                  : pickText('Plan je usklađen', 'Plan is up to date')}
              </button>
              {appliedCount !== null && updates.length === 0 && (
                <span className={`text-[10px] font-medium ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'}`}>
                  {appliedLabel}
                </span>
              )}
            </div>
          )}
          {!onApplyUpdates && (
            <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/25'}`}>
              {pickText(
                'Predlog je samo prikaz — primena roka nije povezana.',
                'Preview only — applying deadline changes is not connected.',
              )}
            </p>
          )}
        </div>
      )}

      {error && (
        <p className="mt-2 text-[11px] text-[#c24b3e]">{error}</p>
      )}

      {loading && (
        <p className={`mt-2 text-[11px] flex items-center gap-1.5 ${isLight ? 'text-stone-400' : 'text-white/35'}`}>
          <RotateCcw className="w-3 h-3 animate-spin" />
          {pickText('Raspoređujem zadatke i smene…', 'Scheduling tasks and shifts…')}
        </p>
      )}
    </section>
  );
};
