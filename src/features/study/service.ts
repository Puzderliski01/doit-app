/**
 * DoIT — Study modul: servis (čista logika + perzistencija, bez React-a i DOM-a).
 *
 * Pravila (isto kao u LifeOS `modules/<feature>/service.js`):
 *  - funkcije su čiste gde god je moguće (lako se testiraju);
 *  - persistencija ide preko `core/storage` (localStorage), ne direktno iz view-a;
 *  - promene emituju događaje na `core/eventBus`.
 */

import { eventBus } from '../../core/eventBus';
import { STORAGE_KEYS, readJSON, userKey, writeJSON } from '../../core/storage';
import {
  DEFAULT_POMODORO,
  DEFAULT_STUDY_STATE,
  STUDY_COLORS,
  type PomodoroPhase,
  type PomodoroSettings,
  type PomodoroState,
  type StudyActiveTimer,
  type StudyKind,
  type StudySession,
  type StudyState,
  type StudySubject,
  type StudyTargets,
} from './types';

/* ===== ID i normalizacija ===== */

export function uid(prefix = 'study'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeSubjectInput(input: { name?: string; color?: string }): StudySubject {
  const name = String(input?.name ?? '').trim();
  if (!name) throw new Error('Naziv predmeta je obavezan.');
  if (name.length > 60) throw new Error('Naziv predmeta je predug (max 60 znakova).');

  const color = String(input?.color ?? '').trim();
  return {
    id: uid('subj'),
    name,
    color: STUDY_COLORS.includes(color as (typeof STUDY_COLORS)[number])
      ? color
      : STUDY_COLORS[0],
    archived: false,
    createdAt: new Date().toISOString(),
  };
}

export function normalizeTargets(input: Partial<StudyTargets>): StudyTargets {
  const clamp = (n: unknown, min: number, max: number, fallback: number) => {
    const value = Number(n);
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.round(value)));
  };
  return {
    dailyMinutes: clamp(input?.dailyMinutes, 0, 24 * 60, DEFAULT_STUDY_STATE.targets.dailyMinutes),
    weeklyMinutes: clamp(input?.weeklyMinutes, 0, 7 * 24 * 60, DEFAULT_STUDY_STATE.targets.weeklyMinutes),
  };
}

export function normalizePomodoro(input: Partial<PomodoroSettings>): PomodoroSettings {
  const clamp = (n: unknown, min: number, max: number, fallback: number) => {
    const value = Number(n);
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.round(value)));
  };
  return {
    focusMinutes: clamp(input?.focusMinutes, 1, 180, DEFAULT_POMODORO.focusMinutes),
    shortBreakMinutes: clamp(input?.shortBreakMinutes, 1, 60, DEFAULT_POMODORO.shortBreakMinutes),
    longBreakMinutes: clamp(input?.longBreakMinutes, 1, 90, DEFAULT_POMODORO.longBreakMinutes),
    cyclesBeforeLongBreak: clamp(input?.cyclesBeforeLongBreak, 2, 12, DEFAULT_POMODORO.cyclesBeforeLongBreak),
  };
}

/* ===== Datumi (lokalni, YYYY-MM-DD) ===== */

export function toLocalDateKey(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** ponedeljak te nedelje, lokalno 00:00 */
export function weekStart(date: Date = new Date()): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const shift = d.getDay() === 0 ? 6 : d.getDay() - 1;
  d.setDate(d.getDate() - shift);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

/* ===== Statistika sesija ===== */

/** Minuti u sesiji; ako je u toku, računa do `now`. */
export function sessionMinutes(session: StudySession, now: Date = new Date()): number {
  const start = new Date(session.startedAt).getTime();
  if (!Number.isFinite(start)) return 0;
  const end = session.endedAt ? new Date(session.endedAt).getTime() : now.getTime();
  if (!Number.isFinite(end) || end < start) return 0;
  return Math.max(0, Math.round((end - start) / 60000));
}

export function sessionDateKey(session: StudySession): string {
  return toLocalDateKey(new Date(session.startedAt));
}

export function isRunning(session: StudySession): boolean {
  return session.endedAt === null;
}

export function subjectMinutes(sessions: StudySession[], subjectId: string | null): number {
  return sessions
    .filter((s) => s.subjectId === subjectId && s.endedAt)
    .reduce((sum, s) => sum + s.minutes, 0);
}

export function minutesOnDate(sessions: StudySession[], dateKey: string, kind?: StudyKind): number {
  return sessions
    .filter((s) => s.endedAt && sessionDateKey(s) === dateKey && (!kind || s.kind === kind))
    .reduce((sum, s) => sum + s.minutes, 0);
}

export function minutesThisWeek(sessions: StudySession[], now: Date = new Date()): number {
  const from = weekStart(now);
  const to = addDays(from, 7);
  return sessions
    .filter((s) => {
      if (!s.endedAt) return false;
      const t = new Date(s.startedAt).getTime();
      return t >= from.getTime() && t < to.getTime();
    })
    .reduce((sum, s) => sum + s.minutes, 0);
}

export function minutesToday(sessions: StudySession[], now: Date = new Date()): number {
  return minutesOnDate(sessions, toLocalDateKey(now));
}

/** Uzastopni dani (zaključno sa danas/jučе) u kojima je bilo učenja. */
export function studyStreak(sessions: StudySession[], now: Date = new Date()): number {
  const days = new Set(
    sessions.filter((s) => s.endedAt).map((s) => sessionDateKey(s))
  );
  if (days.size === 0) return 0;

  let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // ako danas još nema sesije, streak može ići od juče
  if (!days.has(toLocalDateKey(cursor))) {
    cursor = addDays(cursor, -1);
    if (!days.has(toLocalDateKey(cursor))) return 0;
  }

  let streak = 0;
  while (days.has(toLocalDateKey(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function progressPercent(current: number, target: number): number {
  if (target <= 0) return current > 0 ? 100 : 0;
  return Math.min(100, Math.round((current / target) * 100));
}

/* ===== Formatiranje ===== */

export function formatMinutes(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/* ===== Pomodoro (faze) ===== */

export function phaseMinutes(settings: PomodoroSettings, phase: PomodoroPhase): number {
  if (phase === 'focus') return settings.focusMinutes;
  if (phase === 'shortBreak') return settings.shortBreakMinutes;
  return settings.longBreakMinutes;
}

export function phaseTotalSeconds(settings: PomodoroSettings, phase: PomodoroPhase): number {
  return phaseMinutes(settings, phase) * 60;
}

/**
 * Koliko je preostalo u fazi (sekunde).
 *  - pauzirana faza: vraća zamrznuti `pausedRemainingSeconds` (ne teče dok je pauza);
 *  - aktivna/nezapočeta: računa iz `phaseStartedAt`, pa je tačan i posle
 *    pozadine/restarta. Rezultat se nikad ne penje iznad trajanja faze
 *    (zaštita od stale `now` u prošlosti); negativan = faza je istekla.
 */
export function phaseRemainingSeconds(
  state: PomodoroState,
  settings: PomodoroSettings,
  now: Date = new Date()
): number {
  const totalSeconds = phaseTotalSeconds(settings, state.phase);

  if (
    !state.running &&
    typeof state.pausedRemainingSeconds === 'number' &&
    Number.isFinite(state.pausedRemainingSeconds)
  ) {
    return Math.min(totalSeconds, Math.max(0, Math.floor(state.pausedRemainingSeconds)));
  }

  if (!state.phaseStartedAt) return totalSeconds;
  const started = new Date(state.phaseStartedAt).getTime();
  if (!Number.isFinite(started)) return totalSeconds;
  const elapsed = Math.floor((now.getTime() - started) / 1000);
  return Math.min(totalSeconds, totalSeconds - elapsed);
}

/** Sledeća faza posle završene (bilo da je istekla ili je korisnik preskočio). */
export function nextPhase(state: PomodoroState): PomodoroPhase {
  if (state.phase !== 'focus') return 'focus';
  const after = state.completedCycles + 1;
  return after % 4 === 0 ? 'longBreak' : 'shortBreak';
}

export function startPhase(state: PomodoroState, now: Date = new Date()): PomodoroState {
  return {
    ...state,
    phase: nextPhase(state),
    phaseStartedAt: now.toISOString(),
    running: true,
  };
}

/** Završava tekuću fazu i vraća novo stanje + da li je bio fokus ciklus. */
export function completePhase(state: PomodoroState): { state: PomodoroState; wasFocus: boolean } {
  const wasFocus = state.phase === 'focus';
  const completedCycles = wasFocus ? state.completedCycles + 1 : state.completedCycles;
  return {
    state: {
      ...state,
      completedCycles,
      phase: nextPhase(state),
      phaseStartedAt: null,
      pausedRemainingSeconds: null,
      running: false,
    },
    wasFocus,
  };
}

/* ===== Perzistencija (localStorage, per-user) ===== */

export type StudyStore = {
  load(userId?: string | null): StudyState;
  save(state: StudyState, userId?: string | null): void;
  reset(userId?: string | null): StudyState;
};

export function createStudyStore(): StudyStore {
  function key(userId?: string | null): string {
    return userKey(STORAGE_KEYS.STUDY, userId ?? null);
  }

  function load(userId?: string | null): StudyState {
    const raw = readJSON<Partial<StudyState>>(key(userId));
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_STUDY_STATE };

    const sessions = Array.isArray(raw.sessions)
      ? raw.sessions.filter(
          (s): s is StudySession =>
            !!s && typeof s === 'object' && typeof (s as StudySession).id === 'string' &&
            typeof (s as StudySession).startedAt === 'string'
        )
      : [];

    const subjects = Array.isArray(raw.subjects)
      ? raw.subjects.filter(
          (s): s is StudySubject => !!s && typeof s === 'object' && typeof (s as StudySubject).id === 'string'
        )
      : [];

    return {
      ...DEFAULT_STUDY_STATE,
      ...raw,
      version: 1,
      subjects,
      sessions,
      targets: normalizeTargets(raw.targets ?? {}),
      pomodoro: normalizePomodoro(raw.pomodoro ?? {}),
      pomodoroState: { ...DEFAULT_STUDY_STATE.pomodoroState, ...(raw.pomodoroState ?? {}) },
      activeTimer: raw.activeTimer ?? null,
    };
  }

  function save(state: StudyState, userId?: string | null): void {
    writeJSON(key(userId), state);
  }

  function reset(userId?: string | null): StudyState {
    const fresh = { ...DEFAULT_STUDY_STATE };
    save(fresh, userId);
    return fresh;
  }

  return { load, save, reset };
}

export const studyStore = createStudyStore();

/* ===== Akcije (emituju događaje) ===== */

export function createStudyActions(store: StudyStore = studyStore) {
  function startTimer(
    state: StudyState,
    input: { subjectId: string | null; kind?: StudyKind; note?: string; taskId?: string | null },
    userId?: string | null,
    now: Date = new Date()
  ): StudyState {
    const next: StudyState = {
      ...state,
      activeTimer: {
        subjectId: input.subjectId,
        kind: input.kind ?? 'study',
        startedAt: now.toISOString(),
        note: String(input.note ?? '').trim(),
        taskId: input.taskId ?? null,
      },
    };
    store.save(next, userId);
    return next;
  }

  function stopTimer(state: StudyState, userId?: string | null, now: Date = new Date()): StudyState {
    const timer = state.activeTimer;
    if (!timer) return state;

    const startedAt = new Date(timer.startedAt).getTime();
    if (!Number.isFinite(startedAt)) {
      const next = { ...state, activeTimer: null };
      store.save(next, userId);
      return next;
    }

    const minutes = Math.max(1, Math.round((now.getTime() - startedAt) / 60000));
    const session: StudySession = {
      id: uid('ses'),
      subjectId: timer.subjectId,
      kind: timer.kind,
      startedAt: timer.startedAt,
      endedAt: now.toISOString(),
      minutes,
      note: timer.note,
      taskId: timer.taskId ?? null,
    };

    const next: StudyState = {
      ...state,
      activeTimer: null,
      sessions: [session, ...state.sessions],
    };
    store.save(next, userId);

    eventBus.emit('study:session-completed', {
      subjectId: session.subjectId ?? '',
      minutes: session.minutes,
      date: sessionDateKey(session),
    });
    if (session.kind === 'focus') {
      eventBus.emit('study:focus-completed', {
        subjectId: session.subjectId,
        cycles: 1,
        minutes: session.minutes,
      });
    }
    return next;
  }

  function discardTimer(state: StudyState, userId?: string | null): StudyState {
    const next = { ...state, activeTimer: null };
    store.save(next, userId);
    return next;
  }

  function addSubject(state: StudyState, input: { name: string; color?: string }, userId?: string | null): StudyState {
    const subject = normalizeSubjectInput(input);
    const next = { ...state, subjects: [...state.subjects, subject] };
    store.save(next, userId);
    return next;
  }

  function updateSubject(
    state: StudyState,
    id: string,
    patch: Partial<Pick<StudySubject, 'name' | 'color' | 'archived'>>,
    userId?: string | null
  ): StudyState {
    const next = {
      ...state,
      subjects: state.subjects.map((s) =>
        s.id === id
          ? {
              ...s,
              ...(patch.name !== undefined ? { name: String(patch.name).trim() || s.name } : {}),
              ...(patch.color !== undefined ? { color: patch.color } : {}),
              ...(patch.archived !== undefined ? { archived: !!patch.archived } : {}),
            }
          : s
      ),
    };
    store.save(next, userId);
    return next;
  }

  function deleteSubject(state: StudyState, id: string, userId?: string | null): StudyState {
    // sesije ostaju (subjectId=postoji kao null reference), predmet se skida
    const next = {
      ...state,
      subjects: state.subjects.filter((s) => s.id !== id),
      sessions: state.sessions.map((s) => (s.subjectId === id ? { ...s, subjectId: null } : s)),
      activeTimer: state.activeTimer?.subjectId === id ? null : state.activeTimer,
    };
    store.save(next, userId);
    return next;
  }

  function addManualSession(
    state: StudyState,
    input: { subjectId: string | null; minutes: number; date: string; note?: string; kind?: StudyKind },
    userId?: string | null
  ): StudyState {
    const minutes = Math.min(24 * 60, Math.max(1, Math.round(Number(input.minutes) || 0)));
    const datePart = /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : toLocalDateKey();
    const [y, m, d] = datePart.split('-').map(Number);
    const startedAt = new Date(y, m - 1, d, 9, 0, 0, 0);
    const endedAt = new Date(startedAt.getTime() + minutes * 60000);

    const session: StudySession = {
      id: uid('ses'),
      subjectId: input.subjectId,
      kind: input.kind ?? 'study',
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      minutes,
      note: String(input.note ?? '').trim(),
    };

    const next = { ...state, sessions: [session, ...state.sessions] };
    store.save(next, userId);
    eventBus.emit('study:session-completed', {
      subjectId: session.subjectId ?? '',
      minutes,
      date: datePart,
    });
    return next;
  }

  function deleteSession(state: StudyState, id: string, userId?: string | null): StudyState {
    const next = { ...state, sessions: state.sessions.filter((s) => s.id !== id) };
    store.save(next, userId);
    return next;
  }

  function setTargets(state: StudyState, targets: Partial<StudyTargets>, userId?: string | null): StudyState {
    const next = { ...state, targets: normalizeTargets({ ...state.targets, ...targets }) };
    store.save(next, userId);
    return next;
  }

  function setPomodoro(state: StudyState, pomodoro: Partial<PomodoroSettings>, userId?: string | null): StudyState {
    const next = { ...state, pomodoro: normalizePomodoro({ ...state.pomodoro, ...pomodoro }) };
    store.save(next, userId);
    return next;
  }

  function startPomodoro(state: StudyState, userId?: string | null, now: Date = new Date()): StudyState {
    const p = state.pomodoroState;
    // Već teče: ne diraj phaseStartedAt (inače bi svaki klik resetovao fazu).
    if (p.running) return state;

    const total = phaseTotalSeconds(state.pomodoro, p.phase);
    let remaining: number;
    if (typeof p.pausedRemainingSeconds === 'number' && Number.isFinite(p.pausedRemainingSeconds)) {
      remaining = Math.min(total, Math.max(0, Math.floor(p.pausedRemainingSeconds)));
    } else if (p.phaseStartedAt) {
      // Stariji zapis bez pausedRemainingSeconds: nastavi od trenutnog ostatka.
      remaining = Math.min(total, Math.max(0, phaseRemainingSeconds(p, state.pomodoro, now)));
    } else {
      remaining = total;
    }

    // phaseStartedAt se pomera u prošlost za već protekao deo, pa je
    // preostalo vreme odmah tačno (i posle reload-a / pauze).
    const startedAt = new Date(now.getTime() - (total - remaining) * 1000);
    const next: StudyState = {
      ...state,
      pomodoroState: {
        ...p,
        phaseStartedAt: startedAt.toISOString(),
        pausedRemainingSeconds: null,
        running: true,
      },
    };
    store.save(next, userId);
    return next;
  }

  function pausePomodoro(state: StudyState, userId?: string | null, now: Date = new Date()): StudyState {
    const p = state.pomodoroState;
    if (!p.running) return state;

    const total = phaseTotalSeconds(state.pomodoro, p.phase);
    const remaining = Math.min(total, Math.max(0, phaseRemainingSeconds(p, state.pomodoro, now)));
    const next: StudyState = {
      ...state,
      pomodoroState: {
        ...p,
        running: false,
        pausedRemainingSeconds: remaining,
      },
    };
    store.save(next, userId);
    return next;
  }

  function skipPomodoro(state: StudyState, userId?: string | null, now: Date = new Date()): StudyState {
    const { state: completed } = completePhase(state.pomodoroState);
    const next: StudyState = {
      ...state,
      pomodoroState: {
        ...completed,
        phaseStartedAt: now.toISOString(),
        pausedRemainingSeconds: null,
        running: true,
      },
    };
    store.save(next, userId);
    return next;
  }

  function finishPomodoroPhase(state: StudyState, userId?: string | null): StudyState {
    const { state: completed, wasFocus } = completePhase(state.pomodoroState);
    const next: StudyState = { ...state, pomodoroState: completed };
    store.save(next, userId);
    if (wasFocus) {
      eventBus.emit('study:focus-completed', {
        subjectId: state.activeTimer?.subjectId ?? null,
        cycles: completed.completedCycles,
        minutes: state.pomodoro.focusMinutes,
      });
    }
    return next;
  }

  return {
    startTimer,
    stopTimer,
    discardTimer,
    addSubject,
    updateSubject,
    deleteSubject,
    addManualSession,
    deleteSession,
    setTargets,
    setPomodoro,
    startPomodoro,
    pausePomodoro,
    skipPomodoro,
    finishPomodoroPhase,
  };
}

export const studyActions = createStudyActions();