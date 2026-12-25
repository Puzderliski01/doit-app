/**
 * DoIT — Study modul: React hook (stanje + akcije).
 *
 * View sloj ostaje tanak: sve logike je u `service.ts` (čisto, testirano),
 * hook samo drži stanje u memoriji i persistuje kroz `studyStore`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createStudyActions,
  minutesThisWeek,
  minutesToday,
  studyStreak,
  studyStore,
  toLocalDateKey,
} from './service';
import { DEFAULT_STUDY_STATE, type StudyState } from './types';

export function useStudy(userId?: string | null) {
  const [state, setState] = useState<StudyState>(() => studyStore.load(userId ?? null));
  const actions = useMemo(() => createStudyActions(studyStore), []);
  const userIdRef = useRef(userId ?? null);
  const loadedForRef = useRef<string | null>(userId ?? null);

  // Kada se korisnik promeni (login/logout/guest), ponovo učitaj svoj namespace.
  useEffect(() => {
    const nextId = userId ?? null;
    userIdRef.current = nextId;
    if (loadedForRef.current === nextId) return;
    loadedForRef.current = nextId;
    setState(studyStore.load(nextId));
  }, [userId]);

  const update = useCallback((updater: (prev: StudyState) => StudyState) => {
    setState((prev) => {
      const next = updater(prev);
      studyStore.save(next, userIdRef.current);
      return next;
    });
  }, []);

  const today = toLocalDateKey();

  const stats = useMemo(
    () => ({
      todayMinutes: minutesToday(state.sessions),
      weekMinutes: minutesThisWeek(state.sessions),
      streak: studyStreak(state.sessions),
      dailyPercent:
        state.targets.dailyMinutes > 0
          ? Math.min(100, Math.round((minutesToday(state.sessions) / state.targets.dailyMinutes) * 100))
          : 0,
      weeklyPercent:
        state.targets.weeklyMinutes > 0
          ? Math.min(100, Math.round((minutesThisWeek(state.sessions) / state.targets.weeklyMinutes) * 100))
          : 0,
      activeSessions: state.sessions.filter((s) => !s.endedAt).length,
    }),
    [state.sessions, state.targets]
  );

  const subjectById = useCallback(
    (id: string | null | undefined) => state.subjects.find((s) => s.id === id) ?? null,
    [state.subjects]
  );

  const reset = useCallback(() => {
    setState({ ...DEFAULT_STUDY_STATE });
    studyStore.save(DEFAULT_STUDY_STATE, userIdRef.current);
  }, []);

  return {
    state,
    stats,
    today,
    subjectById,
    reset,
    update,
    actions: {
      ...actions,
      // wrap-ovi da svaka akcija odmah osveži lokalno stanje
      startTimer: (input: Parameters<typeof actions.startTimer>[1], now?: Date) =>
        update((prev) => actions.startTimer(prev, input, userIdRef.current, now)),
      stopTimer: (now?: Date) => update((prev) => actions.stopTimer(prev, userIdRef.current, now)),
      discardTimer: () => update((prev) => actions.discardTimer(prev, userIdRef.current)),
      addSubject: (input: { name: string; color?: string }) =>
        update((prev) => actions.addSubject(prev, input, userIdRef.current)),
      updateSubject: (id: string, patch: Parameters<typeof actions.updateSubject>[2]) =>
        update((prev) => actions.updateSubject(prev, id, patch, userIdRef.current)),
      deleteSubject: (id: string) => update((prev) => actions.deleteSubject(prev, id, userIdRef.current)),
      addManualSession: (input: Parameters<typeof actions.addManualSession>[1]) =>
        update((prev) => actions.addManualSession(prev, input, userIdRef.current)),
      deleteSession: (id: string) => update((prev) => actions.deleteSession(prev, id, userIdRef.current)),
      setTargets: (targets: Parameters<typeof actions.setTargets>[1]) =>
        update((prev) => actions.setTargets(prev, targets, userIdRef.current)),
      setPomodoro: (pomodoro: Parameters<typeof actions.setPomodoro>[1]) =>
        update((prev) => actions.setPomodoro(prev, pomodoro, userIdRef.current)),
      startPomodoro: () => update((prev) => actions.startPomodoro(prev, userIdRef.current)),
      pausePomodoro: () => update((prev) => actions.pausePomodoro(prev, userIdRef.current)),
      skipPomodoro: () => update((prev) => actions.skipPomodoro(prev, userIdRef.current)),
      finishPomodoroPhase: () => update((prev) => actions.finishPomodoroPhase(prev, userIdRef.current)),
    },
  };
}

export type StudyApi = ReturnType<typeof useStudy>;