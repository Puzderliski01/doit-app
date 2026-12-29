import React, { useMemo, useState } from 'react';
import { AlertTriangle, Bell, Check, CheckCircle2, ShoppingCart, Sparkles } from 'lucide-react';
import { useHouse } from './store';
import { buildCoachInsights, type CoachInsight } from './coach';
import { haptic } from '../utils/haptics';

interface HouseCoachCardProps {
  isLight: boolean;
  onNotify?: (title: string, message: string) => void;
}

const ICONS: Record<CoachInsight['kind'], React.ReactNode> = {
  member_behind: <AlertTriangle className="h-4 w-4" />,
  shopping: <ShoppingCart className="h-4 w-4" />,
  all_done: <CheckCircle2 className="h-4 w-4" />,
  on_track: <Sparkles className="h-4 w-4" />,
  empty: <Sparkles className="h-4 w-4" />,
};

export const HouseCoachCard: React.FC<HouseCoachCardProps> = ({ isLight, onNotify }) => {
  const { s } = useHouse();
  const [sent, setSent] = useState<Record<string, boolean>>({});

  const insights = useMemo(() => buildCoachInsights(s, new Date()), [s]);

  const sendReminder = (insight: CoachInsight) => {
    if (!insight.reminder || !onNotify) return;
    haptic.lightTap();
    onNotify(insight.reminder.title, insight.reminder.message);
    setSent((prev) => ({ ...prev, [insight.id]: true }));
  };

  return (
    <section className={isLight ? 'card-light p-4' : 'card-dark p-4'}>
      <div className="mb-3 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-[#c6a667]" />
        <h2 className={`text-[13px] font-semibold uppercase tracking-wider ${isLight ? 'text-stone-500' : 'text-white/50'}`}>
          Kuća coach
        </h2>
      </div>

      <ul className="space-y-2">
        {insights.map((insight) => {
          const toneCls =
            insight.tone === 'warn'
              ? isLight
                ? 'border-[#c6a667]/25 bg-[#c6a667]/[0.08] text-[#7a6233]'
                : 'border-[#c6a667]/25 bg-[#c6a667]/10 text-[#c6a667]'
              : insight.tone === 'positive'
                ? isLight
                  ? 'border-[#7f9c78]/30 bg-[#7f9c78]/10 text-[#5f7c58]'
                  : 'border-[#7f9c78]/25 bg-[#7f9c78]/10 text-[#7f9c78]'
                : isLight
                  ? 'border-black/5 bg-stone-50 text-stone-500'
                  : 'border-white/5 bg-white/[0.02] text-white/50';

          return (
            <li key={insight.id} className={`rounded-xl border p-3 ${toneCls}`}>
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 shrink-0">{ICONS[insight.kind]}</span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold ${isLight ? 'text-stone-900' : 'text-white'}`}>
                    {insight.title}
                  </p>
                  <p className={`mt-0.5 text-xs ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
                    {insight.message}
                  </p>
                  {insight.reminder && (
                    <div className="mt-2">
                      {onNotify ? (
                        sent[insight.id] ? (
                          <span className={`inline-flex items-center gap-1 text-xs font-semibold ${isLight ? 'text-[#5f7c58]' : 'text-[#c6a667]'}`}>
                            <Check size={13} strokeWidth={3} /> Podsetnik poslat
                          </span>
                        ) : (
                          <button
                            onClick={() => sendReminder(insight)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                              isLight
                                ? 'bg-[#c6a667]/15 text-[#7a6233] hover:bg-[#c6a667]/25'
                                : 'bg-[#c6a667]/15 text-[#c6a667] hover:bg-[#c6a667]/25'
                            }`}
                          >
                            <Bell size={13} /> Pošalji podsetnik
                          </button>
                        )
                      ) : (
                        <span className={`text-[11px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                          Podsetnik nije povezan.
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
