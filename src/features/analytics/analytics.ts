/**
 * DoIT — Faza 5 / 4: Privatna analytics (čista logika, bez React-a).
 *
 * Broji samo lokalne događaje: koji ekrani se posećuju i koje se akcije
 * koriste, plus zadnji otvoreni ekran (gde se korisnik zaustavio). Nema
 * oglasa, nema ličnih podataka, nema mrežnih poziva. Opt-out je prvi red.
 */
import type { ViewMode } from '../../types';

export type AnalyticsScreen = ViewMode | 'landing' | 'login';

export type AnalyticsAction =
  | 'task_created'
  | 'task_completed'
  | 'house_shift_done'
  | 'shopping_item_added'
  | 'workout_logged'
  | 'ai_used'
  | 'landing_download_click'
  | 'landing_open_web';

export interface AnalyticsState {
  version: 1;
  enabled: boolean;
  screens: Record<string, number>;
  actions: Record<string, number>;
  lastScreen: string | null;
  lastAction: string | null;
  lastActiveAt: string | null;
  activeDays: string[];
  totalEvents: number;
}

export interface AnalyticsSummary {
  totalEvents: number;
  screens: Record<string, number>;
  actions: Record<string, number>;
  lastScreen: string | null;
  lastAction: string | null;
  lastActiveAt: string | null;
  activeDays: number;
  topScreen: { name: string; count: number } | null;
  topAction: { name: string; count: number } | null;
  usageLine: string;
}

export const ANALYTICS_STORAGE_KEY = 'doit_analytics_v1';
export const ANALYTICS_OPT_OUT_KEY = 'doit_analytics_opt_out';
export const ANALYTICS_MAX_DAYS = 60;
export const ANALYTICS_MAX_KEYS = 24;

export const ANALYTICS_SCREEN_LABELS: Record<AnalyticsScreen, string> = {
  home: 'Početna',
  tasks: 'Zadaci',
  fitness: 'Fitnes',
  settings: 'Podešavanja',
  house: 'Kuća',
  study: 'Učenje',
  browse: 'Pregled',
  groups: 'Grupe',
  matrix: 'Matrica',
  calendar: 'Kalendar',
  meal: 'Ishrana',
  rewards: 'Nagrade',
  landing: 'Landing',
  login: 'Prijava',
};

export const ANALYTICS_ACTION_LABELS: Record<AnalyticsAction, string> = {
  task_created: 'Novi zadatak',
  task_completed: 'Završen zadatak',
  house_shift_done: 'Kućna smena',
  shopping_item_added: 'Stavka u listi',
  workout_logged: 'Trening upisan',
  ai_used: 'AI odgovor',
  landing_download_click: 'Klik: Preuzmi app',
  landing_open_web: 'Klik: Otvori na webu',
};

export function createEmptyAnalytics(enabled = true): AnalyticsState {
  return {
    version: 1,
    enabled,
    screens: {},
    actions: {},
    lastScreen: null,
    lastAction: null,
    lastActiveAt: null,
    activeDays: [],
    totalEvents: 0,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeCounts(raw: unknown): Record<string, number> {
  if (!isRecord(raw)) return {};
  const out: Record<string, number> = {};
  const keys = Object.keys(raw)
    .filter((k) => k.length > 0 && k.length <= 40)
    .slice(0, ANALYTICS_MAX_KEYS);
  for (const key of keys) {
    const n = raw[key];
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) {
      out[key] = Math.min(1_000_000, Math.floor(n));
    }
  }
  return out;
}

/** Validira i čisti sačuvani JSON; sve nepoznato → podrazumevano stanje. */
export function normalizeAnalytics(raw: unknown, enabled = true): AnalyticsState {
  if (!isRecord(raw)) return createEmptyAnalytics(enabled);
  const activeDays = Array.isArray(raw.activeDays)
    ? Array.from(
        new Set(
          raw.activeDays.filter(
            (d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d),
          ),
        ),
      )
        .sort()
        .slice(-ANALYTICS_MAX_DAYS)
    : [];
  const totalEvents =
    typeof raw.totalEvents === 'number' && Number.isFinite(raw.totalEvents) && raw.totalEvents >= 0
      ? Math.floor(raw.totalEvents)
      : 0;
  return {
    version: 1,
    enabled,
    screens: sanitizeCounts(raw.screens),
    actions: sanitizeCounts(raw.actions),
    lastScreen: typeof raw.lastScreen === 'string' && raw.lastScreen ? raw.lastScreen : null,
    lastAction: typeof raw.lastAction === 'string' && raw.lastAction ? raw.lastAction : null,
    lastActiveAt: typeof raw.lastActiveAt === 'string' && raw.lastActiveAt ? raw.lastActiveAt : null,
    activeDays,
    totalEvents,
  };
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function touchDays(days: string[], d: Date): string[] {
  const key = dayKey(d);
  if (days.includes(key)) return days;
  return [...days, key].sort().slice(-ANALYTICS_MAX_DAYS);
}

function bump(
  state: AnalyticsState,
  bucket: 'screens' | 'actions',
  name: string,
  at: Date,
): AnalyticsState {
  if (!state.enabled) return state;
  const current = state[bucket][name] ?? 0;
  const next = { ...state[bucket], [name]: current + 1 };
  return {
    ...state,
    [bucket]: next,
    lastScreen: bucket === 'screens' ? name : state.lastScreen,
    lastAction: bucket === 'actions' ? name : state.lastAction,
    lastActiveAt: at.toISOString(),
    activeDays: touchDays(state.activeDays, at),
    totalEvents: state.totalEvents + 1,
  };
}

/** Belежи posetu ekrana (ignoriše se kad je analytics isključen). */
export function recordScreen(state: AnalyticsState, screen: AnalyticsScreen, at: Date = new Date()): AnalyticsState {
  return bump(state, 'screens', screen, at);
}

/** Beleži korišćenje akcije (ignoriše se kad je analytics isključen). */
export function recordAction(state: AnalyticsState, action: AnalyticsAction, at: Date = new Date()): AnalyticsState {
  return bump(state, 'actions', action, at);
}

export function setAnalyticsEnabled(state: AnalyticsState, enabled: boolean): AnalyticsState {
  return { ...state, enabled };
}

function topEntry(map: Record<string, number>): { name: string; count: number } | null {
  let best: { name: string; count: number } | null = null;
  for (const [name, count] of Object.entries(map)) {
    if (!best || count > best.count) best = { name, count };
  }
  return best;
}

function screenLabel(name: string): string {
  return ANALYTICS_SCREEN_LABELS[name as AnalyticsScreen] ?? name;
}

/** Sažetak za karticu u Podešavanjima i testove — bez mreže i bez PII. */
export function summarizeAnalytics(state: AnalyticsState): AnalyticsSummary {
  const topScreen = topEntry(state.screens);
  const topAction = topEntry(state.actions);
  const parts = [
    `${state.totalEvents} ${state.totalEvents === 1 ? 'događaj' : state.totalEvents < 5 ? 'događaja' : 'događaja'}`,
    `${state.activeDays.length} ${state.activeDays.length === 1 ? 'aktivan dan' : 'aktivnih dana'}`,
  ];
  if (topScreen) parts.push(`najviše: ${screenLabel(topScreen.name)} (${topScreen.count})`);
  if (state.lastScreen) parts.push(`zadnji ekran: ${screenLabel(state.lastScreen)}`);
  return {
    totalEvents: state.totalEvents,
    screens: { ...state.screens },
    actions: { ...state.actions },
    lastScreen: state.lastScreen,
    lastAction: state.lastAction,
    lastActiveAt: state.lastActiveAt,
    activeDays: state.activeDays.length,
    topScreen,
    topAction,
    usageLine: parts.join(' · '),
  };
}
