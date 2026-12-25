/**
 * DoIT — HUD store (podatkovni sloj in-app status bara).
 *
 * App (preko `publishHud`) objavljuje task pulse, broj nepročitanih notifikacija
 * i online stanje; AppStatusBar se pretplaćuje (`useSyncExternalStore`) i crta
 * indikatore + proširivi "control center" panel.
 *
 * Fokus snapshot se računa iz `studyStore` (timestamp-based, preživljava reload)
 * i osvežava se每秒 tick-om u AppStatusBar-u + eventBus događajimaStudy modula.
 *
 * Akcije u status baru/panelu ne dirsppse `currentView` direktno — dispatch-uju
 * window events (`doit:statusbar-navigate` / `doit:statusbar-action`) koji App
 * prima i poziva `setCurrentView` / otvara modal (vidi App.tsx).
 */
import type { Task } from '../types';
import type { PomodoroPhase, StudyState } from '../features/study/types';
import { isDueToday, isOverdue } from '../utils/dateHelpers';
import {
  phaseMinutes,
  phaseRemainingSeconds,
  toLocalDateKey,
} from '../features/study/service';

/* ===== Task pulse ===== */

export interface TaskPulse {
  /** Neradjeni zadaci sa rokom danas. */
  dueToday: number;
  /** Neradjeni zadaci koji su vanredni (prošli rok). */
  overdue: number;
  /** Ukupni neradjeni. */
  pending: number;
  /** Završeni danas (rokom danas ili završeni danas). */
  doneToday: number;
}

/** Čista kalkulacija pulse-a iz liste zadataka (bez React-a). */
export function summarizeTaskPulse(tasks: Task[], now: Date = new Date()): TaskPulse {
  const todayKey = toLocalDateKey(now);
  // Overdue je kalendarski: rok danas se broji kao "danas", ne i kao "overdue".
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let dueToday = 0;
  let overdue = 0;
  let pending = 0;
  let doneToday = 0;

  for (const task of tasks) {
    if (!task.completed) {
      pending += 1;
      if (isDueToday(task.dueDate, now)) dueToday += 1;
      if (isOverdue(task.dueDate, task.completed, startOfToday)) overdue += 1;
    } else {
      const completedKey = task.completedAt
        ? toLocalDateKey(new Date(task.completedAt))
        : null;
      // completedAt je izvor istine kad postoji; dueDate fallback za stare zadatke.
      const finishedToday = completedKey !== null
        ? completedKey === todayKey
        : isDueToday(task.dueDate, now);
      if (finishedToday) doneToday += 1;
    }
  }

  return { dueToday, overdue, pending, doneToday };
}

/* ===== Fokus snapshot (Study/Pomodoro) ===== */

export type FocusSnapshotKind = 'pomodoro' | 'timer';

export interface FocusSnapshot {
  kind: FocusSnapshotKind;
  /** Prikazni naziv: 'Focus'/'Short break'/'Long break' ili ime predmeta. */
  label: string;
  /**
   * pomodoro: preostale sekunde u fazi (clamp na ≥ 0);
   * timer: proteklo sekunde od početka (count-up).
   */
  seconds: number;
  /** Ukupno sekunde faze (samo za pomodoro — za progress traku). */
  totalSeconds?: number;
  phase?: PomodoroPhase;
}

const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: 'Focus',
  shortBreak: 'Short break',
  longBreak: 'Long break',
};

/**
 * Sluča fokus snapshot iz study stanja.
 * Prioritet: aktivna Pomodoro faza (countdown), inače aktivni tajmer (count-up).
 */
export function summarizeFocus(state: StudyState, now: Date = new Date()): FocusSnapshot | null {
  const { pomodoroState, pomodoro, activeTimer } = state;

  if (pomodoroState.running && pomodoroState.phaseStartedAt) {
    const remaining = phaseRemainingSeconds(pomodoroState, pomodoro, now);
    return {
      kind: 'pomodoro',
      label: PHASE_LABELS[pomodoroState.phase],
      seconds: Math.max(0, remaining),
      totalSeconds: phaseMinutes(pomodoro, pomodoroState.phase) * 60,
      phase: pomodoroState.phase,
    };
  }

  if (activeTimer) {
    const started = new Date(activeTimer.startedAt).getTime();
    const elapsed = Number.isFinite(started)
      ? Math.max(0, Math.floor((now.getTime() - started) / 1000))
      : 0;
    const subject = activeTimer.subjectId
      ? state.subjects.find((s) => s.id === activeTimer.subjectId)
      : null;
    return {
      kind: 'timer',
      label: subject ? subject.name : activeTimer.kind === 'focus' ? 'Focus' : 'Study',
      seconds: elapsed,
    };
  }

  return null;
}

/* ===== HUD store (pub/sub, bez React-a) ===== */

export interface HudState {
  /** Task pulse (null dok App nije publish-ovao). */
  tasks: TaskPulse | null;
  /** Nepročitane notifikacije. */
  unread: number;
  /** Online/offline (navigator.onLine). */
  online: boolean;
  /** Aktivni fokus/tajmer (null ako nema). */
  focus: FocusSnapshot | null;
}

const INITIAL_HUD: HudState = {
  tasks: null,
  unread: 0,
  online: true,
  focus: null,
};

let hudState: HudState = INITIAL_HUD;
const listeners = new Set<() => void>();

export function getHud(): HudState {
  return hudState;
}

export function subscribeHud(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Objavljuje delimični patch HUD stanja.
 * Prikazuje se samo ako se bar jedno polje stvarno promenilo (shallow `Object.is`).
 */
export function publishHud(patch: Partial<HudState>): void {
  let changed = false;
  for (const key of Object.keys(patch) as (keyof HudState)[]) {
    if (!Object.is(hudState[key], patch[key])) {
      changed = true;
      break;
    }
  }
  if (!changed) return;
  hudState = { ...hudState, ...patch };
  for (const listener of [...listeners]) listener();
}