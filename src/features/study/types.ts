/**
 * DoIT — Study modul: tipovi.
 *
 * Uzor: LifeOS study modul (predmeti, sesije sa tajmerom, dnevni/nedeljni ciljevi),
 * prošireno fokus (Pomodoro) režimom.
 *
 * Princip: timestamp-based tajmer — trajanje se uvek računa iz `startedAt`/`endedAt`,
 * nikad iz brojača u memoriji, pa preživljava background i restart aplikacije.
 */

export type StudyKind = 'study' | 'focus';

export interface StudySubject {
  id: string;
  name: string;
  color: string;
  /** arhivirani predmeti ostaju u istoriji ali ne u selectu */
  archived: boolean;
  createdAt: string;
}

export interface StudySession {
  id: string;
  subjectId: string | null;
  kind: StudyKind;
  /** ISO timestamp početka */
  startedAt: string;
  /** ISO timestamp kraja (null = u toku) */
  endedAt: string | null;
  /** cela minutaža (zaokruženo na minute pri čuvanju) */
  minutes: number;
  note: string;
  /** opciono: zadatak iz Tasks modula na koji se sesija odnosi */
  taskId?: string | null;
}

/** Aktivni (nesačuvan) tajmer — živi u storage-u da preživi reload. */
export interface StudyActiveTimer {
  subjectId: string | null;
  kind: StudyKind;
  startedAt: string;
  note: string;
  taskId?: string | null;
}

export interface StudyTargets {
  /** cilj po danu, u minutima */
  dailyMinutes: number;
  /** cilj po nedelji (ponedeljak–nedelja), u minutima */
  weeklyMinutes: number;
}

/** Pomodoro stanje (faza + brojač ciklusa). */
export type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak';

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** posle koliko fokusa usledi duga pauza */
  cyclesBeforeLongBreak: number;
}

export interface PomodoroState {
  phase: PomodoroPhase;
  /** ISO timestamp kada je faza počela (preživljava reload) */
  phaseStartedAt: string | null;
  /** Preostale sekunde zamrznute na pauzi; null kad faza nije pauzirana. */
  pausedRemainingSeconds: number | null;
  /** završeni fokus ciklusi u ovom "sdanjem" nizu */
  completedCycles: number;
  running: boolean;
}

export interface StudyState {
  version: 1;
  subjects: StudySubject[];
  sessions: StudySession[];
  targets: StudyTargets;
  pomodoro: PomodoroSettings;
  pomodoroState: PomodoroState;
  activeTimer: StudyActiveTimer | null;
}

export const DEFAULT_POMODORO: PomodoroSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
};

export const STUDY_COLORS = [
  '#c6a667', // champagne (akcenat app-a)
  '#6e8ca0',
  '#7f9c78',
  '#c6a667',
  '#a56a8c',
  '#7d7296',
  '#58848c',
  '#c24b3e',
] as const;

export const DEFAULT_STUDY_STATE: StudyState = {
  version: 1,
  subjects: [],
  sessions: [],
  targets: { dailyMinutes: 60, weeklyMinutes: 420 },
  pomodoro: { ...DEFAULT_POMODORO },
  pomodoroState: {
    phase: 'focus',
    phaseStartedAt: null,
    pausedRemainingSeconds: null,
    completedCycles: 0,
    running: false,
  },
  activeTimer: null,
};