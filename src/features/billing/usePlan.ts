/**
 * DoIT — Faza 5 / 3: Freemium hook (localStorage + useSyncExternalStore).
 *
 * Jedan izvor istine za tier u celoj app: kartice u Home/Trainer čitaju
 * `isPro` pre AI poziva, Settings preko PlanCard menja tier. Nema mreže —
 * u beti je Pro lokalni prekidač na uređaju.
 */
import { useSyncExternalStore } from 'react';
import {
  PLAN_STORAGE_KEY,
  hasFeature,
  normalizePlanTier,
  togglePlanTier,
  type PlanFeature,
  type PlanTier,
} from './plan';

let cached: PlanTier | null = null;
const listeners = new Set<() => void>();

function readStored(): PlanTier {
  try {
    if (typeof localStorage === 'undefined') return 'free';
    return normalizePlanTier(localStorage.getItem(PLAN_STORAGE_KEY));
  } catch {
    return 'free';
  }
}

export function getPlanTier(): PlanTier {
  if (cached === null) cached = readStored();
  return cached;
}

function emit() {
  for (const cb of listeners) cb();
}

export function setPlanTier(tier: PlanTier): void {
  const next = normalizePlanTier(tier);
  cached = next;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(PLAN_STORAGE_KEY, next);
  } catch {
    /* quota / private mode — tier ostaje u memoriji */
  }
  emit();
}

function onStorage(event: StorageEvent) {
  if (event.key !== PLAN_STORAGE_KEY) return;
  cached = normalizePlanTier(event.newValue);
  emit();
}

function subscribePlan(cb: () => void): () => void {
  listeners.add(cb);
  if (listeners.size === 1 && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function usePlan() {
  const tier = useSyncExternalStore(subscribePlan, getPlanTier, () => 'free' as PlanTier);
  return {
    tier,
    isPro: tier === 'pro',
    setTier: setPlanTier,
    toggleTier: () => setPlanTier(togglePlanTier(getPlanTier())),
    feature: (feature: PlanFeature) => hasFeature(tier, feature),
  };
}

/** Za testove: zaboravi keširano stanje (ne dira localStorage). */
export function __resetPlanCacheForTests(): void {
  cached = null;
}
