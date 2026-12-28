/**
 * DoIT — Faza 5 / 3: Freemium (čista logika, bez React-a).
 *
 * Free: zadaci + fitnes + 1 kuća. Pro: AI odgovori, više kuća/grupa, napredni
 * izveštaji i widget paket. Naplata nije povezana — u beti se Pro uključuje
 * lokalno prekidačem u Podešavanjima.
 */

export type PlanTier = 'free' | 'pro';

export type PlanFeature = 'ai' | 'more_houses' | 'more_groups' | 'advanced_reports' | 'widget_pack';

export interface PlanLimits {
  houses: number;
  groups: number;
}

export const PLAN_STORAGE_KEY = 'doit_plan_v1';

export const FREE_LIMITS: PlanLimits = { houses: 1, groups: 1 };
export const PRO_LIMITS: PlanLimits = { houses: 10, groups: 10 };

export const PLAN_FEATURES: {
  id: PlanFeature;
  label: string;
  free: boolean;
  pro: boolean;
}[] = [
  { id: 'ai', label: 'AI uvidi i planovi', free: false, pro: true },
  { id: 'more_houses', label: 'Više od jedne kuće', free: false, pro: true },
  { id: 'more_groups', label: 'Više od jedne grupe', free: false, pro: true },
  { id: 'advanced_reports', label: 'Napredni izveštaji', free: false, pro: true },
  { id: 'widget_pack', label: 'Widget paket', free: false, pro: true },
];

export const PLAN_TIER_LABELS: Record<PlanTier, string> = {
  free: 'Free',
  pro: 'Pro (beta)',
};

export const PLAN_TIER_DESCRIPTIONS: Record<PlanTier, string> = {
  free: 'Zadaci, fitnes i 1 kuća — sve što treba za početak.',
  pro: 'AI, više kuća i grupa, napredni izveštaji i widget paket.',
};

export const AI_PRO_NOTICE = 'AI je deo Pro plana — prikazujem lokalni rezultat.';

/** Bilo koja vrednost → validan tier; nepoznato je uvek free (fail closed). */
export function normalizePlanTier(raw: unknown): PlanTier {
  return raw === 'pro' ? 'pro' : 'free';
}

export function planLimits(tier: PlanTier): PlanLimits {
  return tier === 'pro' ? { ...PRO_LIMITS } : { ...FREE_LIMITS };
}

export function hasFeature(tier: PlanTier, feature: PlanFeature): boolean {
  if (tier === 'pro') return true;
  return PLAN_FEATURES.find((f) => f.id === feature)?.free ?? false;
}

export function canUseAI(tier: PlanTier): boolean {
  return hasFeature(tier, 'ai');
}

/** Da li korisnik sme da napravi još jednu kuću (currentCount = postojeće kuće). */
export function canCreateHouse(currentCount: number, tier: PlanTier): boolean {
  const count = Number.isFinite(currentCount) ? Math.max(0, Math.floor(currentCount)) : 0;
  return count < planLimits(tier).houses;
}

/** Da li korisnik sme da napravi još jednu grupu (currentCount = postojeće grupe). */
export function canCreateGroup(currentCount: number, tier: PlanTier): boolean {
  const count = Number.isFinite(currentCount) ? Math.max(0, Math.floor(currentCount)) : 0;
  return count < planLimits(tier).groups;
}

export function planLimitMessage(kind: 'houses' | 'groups', tier: PlanTier): string {
  if (tier === 'pro') return '';
  if (kind === 'houses') {
    return `Free plan uključuje 1 kuću. Pro otključava do ${PRO_LIMITS.houses} kuća.`;
  }
  return `Free plan uključuje 1 grupu. Pro otključava do ${PRO_LIMITS.groups} grupa.`;
}

export function planTierLabel(tier: PlanTier): string {
  return PLAN_TIER_LABELS[tier];
}

export function togglePlanTier(tier: PlanTier): PlanTier {
  return tier === 'pro' ? 'free' : 'pro';
}
