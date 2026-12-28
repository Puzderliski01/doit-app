/**
 * DoIT — Faza 5 / 4: Privatna analytics (localStorage + useSyncExternalStore).
 *
 * Sve ostaje na uređaju. Opt-out (`ANALYTICS_OPT_OUT_KEY`) je odvojen od
 * stanja da preživi reset i brisanje brojača. Nijedan podatak ne ide na mrežu.
 */
import { useSyncExternalStore } from 'react';
import {
  ANALYTICS_OPT_OUT_KEY,
  ANALYTICS_STORAGE_KEY,
  createEmptyAnalytics,
  normalizeAnalytics,
  recordAction,
  recordScreen,
  setAnalyticsEnabled,
  summarizeAnalytics,
  type AnalyticsAction,
  type AnalyticsScreen,
  type AnalyticsState,
} from './analytics';

let cached: AnalyticsState | null = null;
const listeners = new Set<() => void>();

function readOptOut(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(ANALYTICS_OPT_OUT_KEY) === 'true';
  } catch {
    return false;
  }
}

function readStored(): AnalyticsState {
  const enabled = !readOptOut();
  try {
    if (typeof localStorage === 'undefined') return createEmptyAnalytics(enabled);
    const raw = localStorage.getItem(ANALYTICS_STORAGE_KEY);
    if (!raw) return createEmptyAnalytics(enabled);
    return normalizeAnalytics(JSON.parse(raw), enabled);
  } catch {
    return createEmptyAnalytics(enabled);
  }
}

function getState(): AnalyticsState {
  if (cached === null) cached = readStored();
  return cached;
}

function persist(state: AnalyticsState) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ANALYTICS_STORAGE_KEY, JSON.stringify(state));
    if (state.enabled) localStorage.removeItem(ANALYTICS_OPT_OUT_KEY);
    else localStorage.setItem(ANALYTICS_OPT_OUT_KEY, 'true');
  } catch {
    /* quota / private mode — ostaje u memoriji */
  }
}

function emit() {
  for (const cb of listeners) cb();
}

function commit(next: AnalyticsState) {
  if (next === cached) return;
  cached = next;
  persist(next);
  emit();
}

function onStorage(event: StorageEvent) {
  if (event.key !== ANALYTICS_STORAGE_KEY && event.key !== ANALYTICS_OPT_OUT_KEY) return;
  cached = readStored();
  emit();
}

function subscribeAnalytics(cb: () => void): () => void {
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

/** Beleži posetu ekrana. Tiho ignoriše greške i opt-out. */
export function trackScreen(screen: AnalyticsScreen): void {
  try {
    const next = recordScreen(getState(), screen);
    if (next !== cached) commit(next);
  } catch {
    /* analytics nikad ne sme da obori app */
  }
}

/** Beleži akciju. Tiho ignoriše greške i opt-out. */
export function trackAction(action: AnalyticsAction): void {
  try {
    const next = recordAction(getState(), action);
    if (next !== cached) commit(next);
  } catch {
    /* analytics nikad ne sme da obori app */
  }
}

export function isAnalyticsEnabled(): boolean {
  return getState().enabled;
}

export function setAnalyticsTrackingEnabled(enabled: boolean): void {
  commit(setAnalyticsEnabled(getState(), enabled));
}

export function resetAnalytics(): void {
  commit(createEmptyAnalytics(getState().enabled));
}

export function useAnalytics() {
  const state = useSyncExternalStore(subscribeAnalytics, getState, () => createEmptyAnalytics(false));
  return {
    state,
    summary: summarizeAnalytics(state),
    enabled: state.enabled,
    setEnabled: setAnalyticsTrackingEnabled,
    reset: resetAnalytics,
  };
}

/** Za testove. */
export function __resetAnalyticsCacheForTests(): void {
  cached = null;
}
