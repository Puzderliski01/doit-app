import React from 'react';
import { Check, Crown, Lock, Sparkles } from 'lucide-react';
import { usePlan } from '../features/billing/usePlan';
import {
  AI_PRO_NOTICE,
  FREE_LIMITS,
  PLAN_FEATURES,
  PLAN_TIER_DESCRIPTIONS,
  PRO_LIMITS,
  planTierLabel,
} from '../features/billing/plan';
import { haptic } from '../utils/haptics';

interface PlanCardProps {
  theme: 'dark' | 'light';
}

export const PlanCard: React.FC<PlanCardProps> = ({ theme }) => {
  const isLight = theme === 'light';
  const { tier, isPro, toggleTier } = usePlan();

  return (
    <div data-testid="plan-card" data-tier={tier} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className={`text-sm font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
            {planTierLabel(tier)}
          </p>
          <p className={`text-[11px] mt-0.5 ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
            {PLAN_TIER_DESCRIPTIONS[tier]}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
            isPro
              ? 'bg-[#c6a667]/15 text-[#c6a667]'
              : isLight
                ? 'bg-black/[0.05] text-stone-500'
                : 'bg-white/[0.06] text-white/45'
          }`}
        >
          {isPro ? <Crown className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
          {isPro ? 'Pro' : 'Free'}
        </span>
      </div>

      <div className={`rounded-xl border overflow-hidden ${isLight ? 'border-black/[0.06]' : 'border-white/[0.06]'}`}>
        {PLAN_FEATURES.map((feature) => (
          <div
            key={feature.id}
            className={`flex items-center justify-between gap-2 px-3 py-2 text-[11px] ${
              isLight ? 'bg-black/[0.015] text-stone-700' : 'bg-white/[0.015] text-white/65'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {feature.pro && !isPro ? (
                <Lock className={`w-3 h-3 ${isLight ? 'text-stone-400' : 'text-white/25'}`} />
              ) : (
                <Check className="w-3 h-3 text-[#c6a667]" />
              )}
              {feature.label}
            </span>
            <span className="flex items-center gap-1 shrink-0">
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider ${
                  feature.free
                    ? isLight ? 'bg-emerald-50 text-emerald-700' : 'bg-emerald-500/10 text-emerald-400'
                    : isLight ? 'bg-stone-100 text-stone-400' : 'bg-white/[0.05] text-white/30'
                }`}
              >
                Free
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider ${
                  feature.pro
                    ? isLight ? 'bg-[#c6a667]/15 text-[#7a6233]' : 'bg-[#c6a667]/15 text-[#c6a667]'
                    : isLight ? 'bg-stone-100 text-stone-400' : 'bg-white/[0.05] text-white/30'
                }`}
              >
                Pro
              </span>
            </span>
          </div>
        ))}
      </div>

      <p className={`text-[10px] leading-relaxed ${isLight ? 'text-stone-500' : 'text-white/35'}`}>
        Free: {FREE_LIMITS.houses} kuća i {FREE_LIMITS.groups} grupa. Pro: do {PRO_LIMITS.houses} kuća i {PRO_LIMITS.groups} grupa.{' '}
        {AI_PRO_NOTICE}
      </p>

      <button
        type="button"
        onClick={() => {
          haptic.mediumClick();
          toggleTier();
        }}
        className={`w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition active:scale-[0.98] ${
          isPro
            ? isLight
              ? 'border border-stone-200 text-stone-600 hover:bg-stone-50'
              : 'border border-white/10 text-white/60 hover:bg-white/[0.04]'
            : 'bg-[#c6a667] text-[#14120e] hover:bg-[#d0b078]'
        }`}
      >
        {isPro ? 'Vrati na Free' : <><Sparkles className="w-3.5 h-3.5" /> Uključi Pro (beta)</>}
      </button>
      <p className={`text-[10px] text-center ${isLight ? 'text-stone-400' : 'text-white/25'}`}>
        Beta: Pro se uključuje lokalno na ovom uređaju. Plaćanje još nije povezano.
      </p>
    </div>
  );
};
