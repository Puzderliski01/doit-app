import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatClock,
  formatMinutes,
  minutesOnDate,
  minutesThisWeek,
  minutesToday,
  normalizePomodoro,
  normalizeSubjectInput,
  normalizeTargets,
  phaseRemainingSeconds,
  progressPercent,
  sessionMinutes,
  studyStreak,
  toLocalDateKey,
  weekStart,
  addDays,
  createStudyStore,
  createStudyActions,
  nextPhase,
  completePhase,
  startPhase,
  subjectMinutes,
} from '../src/features/study/service.ts';
import { DEFAULT_STUDY_STATE, type StudySession, type StudyState } from '../src/features/study/types.ts';
import { useMemoryLocalStorage } from './helpers/memory-storage.ts';

function session(over: Partial<StudySession> = {}): StudySession {
  const start = new Date();
  return {
    id: 's1',
    subjectId: 'subj-1',
    kind: 'study',
    startedAt: start.toISOString(),
    endedAt: new Date(start.getTime() + 45 * 60000).toISOString(),
    minutes: 45,
    note: '',
    ...over,
  };
}

describe('study — normalizacija unosa', () => {
  test('normalizeSubjectInput odbija prazan naziv', () => {
    assert.throws(() => normalizeSubjectInput({ name: '   ' }), /Naziv predmeta je obavezan/);
  });

  test('normalizeSubjectInput odbija predug naziv i bira poznatu boju', () => {
    assert.throws(() => normalizeSubjectInput({ name: 'x'.repeat(61) }), /predug/i);
    const s = normalizeSubjectInput({ name: 'Matematika', color: '#notacolor' });
    assert.equal(s.color, '#c6a667');
    assert.equal(s.archived, false);
  });

  test('normalizeTargets ograđuje na opseg i zaokružuje', () => {
    const t = normalizeTargets({ dailyMinutes: -10, weeklyMinutes: 1e9 });
    assert.equal(t.dailyMinutes, 0);
    assert.equal(t.weeklyMinutes, 7 * 24 * 60);
    assert.deepEqual(normalizeTargets({ dailyMinutes: 90.6 }), { dailyMinutes: 91, weeklyMinutes: 420 });
  });

  test('normalizePomodoro ograđuje faze', () => {
    const p = normalizePomodoro({ focusMinutes: 0, shortBreakMinutes: 999, cyclesBeforeLongBreak: 1 });
    assert.equal(p.focusMinutes, 1);
    assert.equal(p.shortBreakMinutes, 60);
    assert.equal(p.cyclesBeforeLongBreak, 2);
  });
});

describe('study — datumi', () => {
  test('toLocalDateKey je lokalni YYYY-MM-DD', () => {
    assert.equal(toLocalDateKey(new Date(2026, 11, 22)), '2026-12-22');
  });

  test('weekStart vraća ponedeljak', () => {
    assert.equal(toLocalDateKey(weekStart(new Date(2026, 11, 22))), '2026-12-21');
    assert.equal(toLocalDateKey(weekStart(new Date(2026, 11, 27))), '2026-12-21'); // nedelja
  });

  test('addDays prelazi mesec', () => {
    assert.equal(toLocalDateKey(addDays(new Date(2026, 11, 30), 3)), '2027-01-02');
  });
});

describe('study — minutža sesija', () => {
  test('sessionMinutes za završenu sesiju', () => {
    assert.equal(sessionMinutes(session({ minutes: 45 })), 45);
  });

  test('sessionMinutes za sesiju u toku računa do now', () => {
    const startedAt = new Date(Date.now() - 30 * 60000).toISOString();
    const s = session({ startedAt, endedAt: null, minutes: 0 });
    assert.ok(sessionMinutes(s) >= 29 && sessionMinutes(s) <= 31);
  });

  test('sessionMinutes ignores pokvaren datum', () => {
    assert.equal(sessionMinutes(session({ startedAt: 'nesto', endedAt: null })), 0);
  });

  test('minutesToday / minutesThisWeek sabiraju samo završene', () => {
    const today = session();
    const running = session({ id: 's2', endedAt: null });
    const old = session({
      id: 's3',
      startedAt: new Date(Date.now() - 40 * 24 * 3600 * 1000).toISOString(),
      endedAt: new Date(Date.now() - 40 * 24 * 3600 * 1000 + 60 * 60000).toISOString(),
      minutes: 60,
    });
    const sessions = [today, running, old];
    assert.equal(minutesToday(sessions), 45);
    assert.equal(minutesThisWeek(sessions), 45);
    assert.equal(minutesOnDate(sessions, toLocalDateKey()), 45);
  });

  test('subjectMinutes Grupiše po predmetu', () => {
    const sessions = [session(), session({ id: 's2', subjectId: 'subj-2', minutes: 20 })];
    assert.equal(subjectMinutes(sessions, 'subj-1'), 45);
    assert.equal(subjectMinutes(sessions, 'subj-2'), 20);
  });

  test('studyStreak broji uzastopne dane i prestaje ako fali dan', () => {
    const day = (offset: number, minutes = 30) => {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      d.setHours(10, 0, 0, 0);
      return session({
        id: `s-${offset}`,
        startedAt: d.toISOString(),
        endedAt: new Date(d.getTime() + minutes * 60000).toISOString(),
        minutes,
      });
    };

    assert.equal(studyStreak([]), 0);
    assert.equal(studyStreak([day(0)]), 1);
    assert.equal(studyStreak([day(0), day(1), day(2)]), 3);
    // rupa: danas + preksjuče → streak = 1 (samo jučе, jer danas postoji)
    assert.equal(studyStreak([day(0), day(2)]), 1);
    // ako danas nema sesije, računa od juče unazad
    assert.equal(studyStreak([day(1), day(2), day(3)]), 3);
  });
});

describe('study — procenti i format', () => {
  test('progressPercent', () => {
    assert.equal(progressPercent(30, 60), 50);
    assert.equal(progressPercent(90, 60), 100);
    assert.equal(progressPercent(0, 0), 0);
    assert.equal(progressPercent(10, 0), 100);
  });

  test('formatMinutes', () => {
    assert.equal(formatMinutes(0), '0m');
    assert.equal(formatMinutes(45), '45m');
    assert.equal(formatMinutes(60), '1h');
    assert.equal(formatMinutes(95), '1h 35m');
    assert.equal(formatMinutes(-5), '0m');
  });

  test('formatClock', () => {
    assert.equal(formatClock(0), '00:00');
    assert.equal(formatClock(65), '01:05');
    assert.equal(formatClock(3599), '59:59');
    assert.equal(formatClock(-10), '00:00');
  });
});

describe('study — pomodoro faze', () => {
  test('phaseRemainingSeconds računa iz phaseStartedAt', () => {
    const state = { ...DEFAULT_STUDY_STATE.pomodoroState, phaseStartedAt: new Date(Date.now() - 5 * 60000).toISOString() };
    // 25 min fokus − 5 min prošlo = 20 min
    assert.equal(phaseRemainingSeconds(state, DEFAULT_STUDY_STATE.pomodoro), 20 * 60);
  });

  test('phaseRemainingSeconds može biti negativan (faza je istekla)', () => {
    const state = { ...DEFAULT_STUDY_STATE.pomodoroState, phaseStartedAt: new Date(Date.now() - 30 * 60000).toISOString() };
    assert.ok(phaseRemainingSeconds(state, DEFAULT_STUDY_STATE.pomodoro) < 0);
  });

  test('nextPhase menja fazu i ide na dugi odmor posle 4 ciklusa', () => {
    const base = { ...DEFAULT_STUDY_STATE.pomodoroState };
    assert.equal(nextPhase(base), 'shortBreak');
    assert.equal(nextPhase({ ...base, completedCycles: 3 }), 'longBreak');
    assert.equal(nextPhase({ ...base, phase: 'shortBreak' }), 'focus');
  });

  test('startPhase pokreće sledeću fazu', () => {
    const started = startPhase(DEFAULT_STUDY_STATE.pomodoroState, new Date(2026, 11, 22, 10, 0));
    assert.equal(started.phase, 'shortBreak');
    assert.equal(started.running, true);
    assert.equal(started.phaseStartedAt, new Date(2026, 11, 22, 10, 0).toISOString());
  });

  test('completePhase broji fokus cikluse i resetuje tajmer', () => {
    const focus = { ...DEFAULT_STUDY_STATE.pomodoroState, phase: 'focus' as const, phaseStartedAt: new Date().toISOString(), running: true };
    const { state, wasFocus } = completePhase(focus);
    assert.equal(wasFocus, true);
    assert.equal(state.completedCycles, 1);
    assert.equal(state.running, false);
    assert.equal(state.phaseStartedAt, null);
    assert.equal(state.pausedRemainingSeconds, null);

    const brk = completePhase({ ...DEFAULT_STUDY_STATE.pomodoroState, phase: 'shortBreak' as const });
    assert.equal(brk.wasFocus, false);
    assert.equal(brk.state.completedCycles, 0);
  });

  test('phaseRemainingSeconds ne prelazi ukupno trajanje kad je now u prošlosti', () => {
    // Regresija: stale `now` iz mount-a je davao 25:25 odmah posle starta.
    const started = new Date(2026, 11, 25, 22, 0, 25);
    const state = {
      ...DEFAULT_STUDY_STATE.pomodoroState,
      phaseStartedAt: started.toISOString(),
      running: true,
    };
    const staleNow = new Date(2026, 11, 25, 22, 0, 0);
    assert.equal(phaseRemainingSeconds(state, DEFAULT_STUDY_STATE.pomodoro, staleNow), 25 * 60);
  });

  test('pauza zamrzava preostalo vreme, a nastavak ide od tog trenutka', () => {
    const { restore } = useMemoryLocalStorage();
    try {
      const store = createStudyStore();
      const actions = createStudyActions(store);
      const t0 = new Date(2026, 11, 25, 22, 0, 0);
      const t13 = new Date(2026, 11, 25, 22, 0, 13);
      const tLater = new Date(2026, 11, 25, 22, 30, 0);

      let state: StudyState = { ...DEFAULT_STUDY_STATE };
      state = actions.startPomodoro(state, null, t0);
      assert.equal(phaseRemainingSeconds(state.pomodoroState, state.pomodoro, t0), 25 * 60);
      assert.equal(phaseRemainingSeconds(state.pomodoroState, state.pomodoro, t13), 25 * 60 - 13);

      state = actions.pausePomodoro(state, null, t13);
      assert.equal(state.pomodoroState.running, false);
      assert.equal(state.pomodoroState.pausedRemainingSeconds, 25 * 60 - 13);

      // dok je pauza, vreme stoji bez obzira na now i reload
      assert.equal(phaseRemainingSeconds(state.pomodoroState, state.pomodoro, tLater), 25 * 60 - 13);
      const reloaded = store.load(null);
      assert.equal(phaseRemainingSeconds(reloaded.pomodoroState, reloaded.pomodoro, tLater), 25 * 60 - 13);

      // nastavak posle pola sata: i dalje 24:47, ne resetuje se na 25:00
      state = actions.startPomodoro(reloaded, null, tLater);
      assert.equal(state.pomodoroState.running, true);
      assert.equal(phaseRemainingSeconds(state.pomodoroState, state.pomodoro, tLater), 25 * 60 - 13);
      assert.equal(
        phaseRemainingSeconds(state.pomodoroState, state.pomodoro, new Date(tLater.getTime() + 1000)),
        25 * 60 - 14
      );
    } finally {
      restore();
    }
  });

  test('startPomodoro dok faza već teče ne resetuje phaseStartedAt', () => {
    const { restore } = useMemoryLocalStorage();
    try {
      const store = createStudyStore();
      const actions = createStudyActions(store);
      const t0 = new Date(2026, 11, 25, 22, 0, 0);
      const t5 = new Date(2026, 11, 25, 22, 0, 5);

      const state = actions.startPomodoro({ ...DEFAULT_STUDY_STATE }, null, t0);
      const startedAt = state.pomodoroState.phaseStartedAt;
      const same = actions.startPomodoro(state, null, t5);
      assert.equal(same, state);
      assert.equal(same.pomodoroState.phaseStartedAt, startedAt);
      assert.equal(phaseRemainingSeconds(same.pomodoroState, same.pomodoro, t5), 25 * 60 - 5);
    } finally {
      restore();
    }
  });

  test('skipPomodoro prelazi na sledeću fazu od punog trajanja i čisti pauzu', () => {
    const { restore } = useMemoryLocalStorage();
    try {
      const store = createStudyStore();
      const actions = createStudyActions(store);
      const t0 = new Date(2026, 11, 25, 22, 0, 0);
      const t13 = new Date(2026, 11, 25, 22, 0, 13);

      let state: StudyState = { ...DEFAULT_STUDY_STATE };
      state = actions.startPomodoro(state, null, t0);
      state = actions.pausePomodoro(state, null, t13);
      state = actions.skipPomodoro(state, null, t13);

      assert.equal(state.pomodoroState.phase, 'shortBreak');
      assert.equal(state.pomodoroState.running, true);
      assert.equal(state.pomodoroState.pausedRemainingSeconds, null);
      assert.equal(phaseRemainingSeconds(state.pomodoroState, state.pomodoro, t13), 5 * 60);
    } finally {
      restore();
    }
  });
});

describe('study — store (persistencija)', () => {
  test('load vraća default kad nema podataka', () => {
    const { restore } = useMemoryLocalStorage();
    try {
      const store = createStudyStore();
      const state = store.load(null);
      assert.deepEqual(state.targets, DEFAULT_STUDY_STATE.targets);
      assert.deepEqual(state.sessions, []);
    } finally {
      restore();
    }
  });

  test('save/load roundtrip čuva sesije i odbacuje smeh', () => {
    const { restore, storage } = useMemoryLocalStorage();
    try {
      const store = createStudyStore();
      const state: StudyState = {
        ...DEFAULT_STUDY_STATE,
        sessions: [session()],
        subjects: [normalizeSubjectInput({ name: 'OET' })],
        targets: { dailyMinutes: 90, weeklyMinutes: 500 },
      };
      store.save(state, 'user-1');

      const loaded = store.load('user-1');
      assert.equal(loaded.sessions.length, 1);
      assert.equal(loaded.subjects.length, 1);
      assert.deepEqual(loaded.targets, { dailyMinutes: 90, weeklyMinutes: 500 });

      // namespace po korisniku — guest ne vidi tuđi namespace
      assert.deepEqual(store.load('other-user').sessions, []);
      assert.deepEqual(store.load(null).sessions, []);

      // pokvaren JSON ne ruši učitavanje
      storage.setItem('doit_study_v1_user-1', '{nevalidno');
      assert.deepEqual(createStudyStore().load('user-1').sessions, []);
    } finally {
      restore();
    }
  });

  test('akcije: start → stop računa minutes i briše tajmer', () => {
    const { restore } = useMemoryLocalStorage();
    try {
      const store = createStudyStore();
      const actions = createStudyActions(store);

      let state: StudyState = { ...DEFAULT_STUDY_STATE };
      state = actions.startTimer(state, { subjectId: 'subj-1', note: 'poglavlje 3' }, null, new Date(Date.now() - 25 * 60000));
      assert.ok(state.activeTimer);

      state = actions.stopTimer(state, null, new Date());
      assert.equal(state.activeTimer, null);
      assert.equal(state.sessions.length, 1);
      assert.ok(state.sessions[0].minutes >= 24 && state.sessions[0].minutes <= 26);
      assert.equal(state.sessions[0].note, 'poglavlje 3');
    } finally {
      restore();
    }
  });

  test('akcije: deleteSubject skinjava predmet ali čuva sesije kao "bez predmeta"', () => {
    const { restore } = useMemoryLocalStorage();
    try {
      const store = createStudyStore();
      const actions = createStudyActions(store);
      const subject = normalizeSubjectInput({ name: 'Fizika' });

      let state: StudyState = { ...DEFAULT_STUDY_STATE, subjects: [subject], sessions: [session({ subjectId: subject.id })] };
      state = actions.deleteSubject(state, subject.id, null);

      assert.equal(state.subjects.length, 0);
      assert.equal(state.sessions.length, 1);
      assert.equal(state.sessions[0].subjectId, null);
    } finally {
      restore();
    }
  });
});