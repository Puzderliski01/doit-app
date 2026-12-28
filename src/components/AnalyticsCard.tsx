import React from 'react';
import { BarChart3, RotateCcw } from 'lucide-react';
import { useAnalytics } from '../features/analytics/useAnalytics';
import {
  ANALYTICS_ACTION_LABELS,
  ANALYTICS_SCREEN_LABELS,
  type AnalyticsAction,
  type AnalyticsScreen,
} from '../features/analytics/analytics';
import { haptic } from '../utils/haptics';

interface AnalyticsCardProps {
  theme: 'dark' | 'light';
}

function labelForScreen(name: string): string {
  return ANALYTICS_SCREEN_LABELS[name as AnalyticsScreen] ?? name;
}

function labelForAction(name: string): string {
  return ANALYTICS_ACTION_LABELS[name as AnalyticsAction] ?? name;
}

export const AnalyticsCard: React.FC<AnalyticsCardProps> = ({ theme }) => {
  const isLight = theme === 'light';
  const { summary, enabled, setEnabled, reset } = useAnalytics();

  const topScreens = Object.entries(summary.screens)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const topActions = Object.entries(summary.actions)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div data-testid="analytics-card" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-semibold ${isLight ? 'text-stone-800' : 'text-white/90'}`}>
            Privatna analitika (lokalno)
          </p>
          <p className={`text-[11px] mt-0.5 leading-relaxed ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
            Broji samo ekrane i akcije na ovom uređaju — bez oglasa, bez ličnih podataka, bez slanja na server.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Lokalna analitika"
          onClick={() => {
            haptic.lightTap();
            setEnabled(!enabled);
          }}
          className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
            enabled ? 'bg-[#c6a667]' : isLight ? 'bg-stone-300' : 'bg-white/10'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
              enabled ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </div>

      {enabled ? (
        <>
          <div className={`rounded-xl p-3 ${isLight ? 'bg-black/[0.025]' : 'bg-white/[0.03]'}`}>
            <div className="flex items-center gap-2 mb-2">
              <BarChart3 className={`w-3.5 h-3.5 ${isLight ? 'text-stone-400' : 'text-white/30'}`} />
              <p className={`text-[11px] font-medium ${isLight ? 'text-stone-600' : 'text-white/55'}`}>
                {summary.usageLine}
              </p>
            </div>

            {topScreens.length === 0 && topActions.length === 0 ? (
              <p className={`text-[11px] ${isLight ? 'text-stone-400' : 'text-white/25'}`}>
                Još nema zabeleženih događaja.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {topScreens.length > 0 && (
                  <div>
                    <p className={`text-[9px] font-semibold uppercase tracking-wider mb-1.5 ${isLight ? 'text-stone-400' : 'text-white/25'}`}>
                      Ekrani
                    </p>
                    <div className="space-y-1">
                      {topScreens.map(([name, count]) => (
                        <div key={name} className={`flex items-center justify-between text-[11px] ${isLight ? 'text-stone-600' : 'text-white/55'}`}>
                          <span>{labelForScreen(name)}</span>
                          <span className="font-mono tabular-nums">{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {topActions.length > 0 && (
                  <div>
                    <p className={`text-[9px] font-semibold uppercase tracking-wider mb-1.5 ${isLight ? 'text-stone-400' : 'text-white/25'}`}>
                      Akcije
                    </p>
                    <div className="space-y-1">
                      {topActions.map(([name, count]) => (
                        <div key={name} className={`flex items-center justify-between text-[11px] ${isLight ? 'text-stone-600' : 'text-white/55'}`}>
                          <span>{labelForAction(name)}</span>
                          <span className="font-mono tabular-nums">{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              haptic.lightTap();
              reset();
            }}
            disabled={summary.totalEvents === 0}
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold transition disabled:opacity-40 ${
              isLight ? 'text-stone-500 hover:text-stone-700' : 'text-white/40 hover:text-white/70'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            Obriši brojače
          </button>
        </>
      ) : (
        <p className={`text-[11px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
          Analitika je isključena — ništa se ne beleži.
        </p>
      )}
    </div>
  );
};
