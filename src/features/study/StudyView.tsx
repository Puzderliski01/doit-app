/**
 * DoIT — Study modul: glavni pogled (Study + Fokus).
 *
 * Pod-tabovi: Danas · Fokus · Predmeti · Istorija · Ciljevi
 * Tajmeri su timestamp-based: trajanje se računa iz `startedAt`, pa tačno
 * radi i kad se aplikacija ugasi/uverture u pozadinu.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  Clock,
  Coffee,
  Flame,
  Pause,
  Play,
  Plus,
  Settings2,
  SkipForward,
  Target,
  Timer,
  Trash2,
} from 'lucide-react';
import { haptic } from '../../utils/haptics';
import { useStudy } from './useStudy';
import {
  formatClock,
  formatMinutes,
  phaseRemainingSeconds,
  sessionDateKey,
  sessionMinutes,
  subjectMinutes,
  toLocalDateKey,
} from './service';
import { STUDY_COLORS, type StudyKind, type StudySubject } from './types';

interface StudyViewProps {
  theme: 'dark' | 'light';
  userId?: string | null;
}

type SubTab = 'today' | 'focus' | 'subjects' | 'history' | 'targets';

const SUB_TABS: { id: SubTab; label: string; icon: React.ReactNode }[] = [
  { id: 'today', label: 'Danas', icon: <Timer className="w-3.5 h-3.5" /> },
  { id: 'focus', label: 'Fokus', icon: <Flame className="w-3.5 h-3.5" /> },
  { id: 'subjects', label: 'Predmeti', icon: <BookOpen className="w-3.5 h-3.5" /> },
  { id: 'history', label: 'Istorija', icon: <CalendarDays className="w-3.5 h-3.5" /> },
  { id: 'targets', label: 'Ciljevi', icon: <Target className="w-3.5 h-3.5" /> },
];

const KindBadge: React.FC<{ kind: StudyKind; isLight: boolean }> = ({ kind, isLight }) => (
  <span
    className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
      kind === 'focus'
        ? 'bg-[#c67a2e]/15 text-[#c67a2e]'
        : isLight
          ? 'bg-stone-100 text-stone-500'
          : 'bg-white/5 text-white/40'
    }`}
  >
    {kind === 'focus' ? 'fokus' : 'učenje'}
  </span>
);

const StatCard: React.FC<{ label: string; value: string; sub?: string; isLight: boolean }> = ({
  label,
  value,
  sub,
  isLight,
}) => (
  <div
    className={`rounded-2xl border p-3 text-center ${
      isLight ? 'border-black/5 bg-white' : 'border-white/5 bg-white/[0.03]'
    }`}
  >
    <p className={`text-[9px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
      {label}
    </p>
    <p className="mt-1 font-heading text-xl text-[#c6a667]">{value}</p>
    {sub && <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>{sub}</p>}
  </div>
);

const ProgressBar: React.FC<{ percent: number; isLight: boolean }> = ({ percent, isLight }) => (
  <div className={`h-1.5 overflow-hidden rounded-full ${isLight ? 'bg-stone-100' : 'bg-white/5'}`}>
    <div
      className="h-full rounded-full bg-[#c6a667] transition-all duration-500"
      style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
    />
  </div>
);

export const StudyView: React.FC<StudyViewProps> = ({ theme, userId }) => {
  const isLight = theme === 'light';
  const { state, stats, subjectById, update, actions } = useStudy(userId);
  const [tab, setTab] = useState<SubTab>('today');
  const [now, setNow] = useState(() => new Date());
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [tick, setTick] = useState(0);

  // 1 Hz kucanje samo dok nešto teče (štedi bateriju)
  const active = !!state.activeTimer || state.pomodoroState.running;
  const intervalRef = useRef<number | null>(null);
  useEffect(() => {
    if (!active) return;
    intervalRef.current = window.setInterval(() => {
      setNow(new Date());
      setTick((t) => t + 1);
    }, 1000);
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [active]);

  // Automatski završi fokus fazu kada istekne
  const pomodoroRemaining = phaseRemainingSeconds(state.pomodoroState, state.pomodoro, now);
  useEffect(() => {
    if (state.pomodoroState.running && state.pomodoroState.phase === 'focus' && pomodoroRemaining <= 0) {
      haptic.mediumClick();
      actions.finishPomodoroPhase();
    }
  }, [pomodoroRemaining, state.pomodoroState.running, state.pomodoroState.phase, actions]);

  const activeSubjects = useMemo(
    () => state.subjects.filter((s) => !s.archived),
    [state.subjects]
  );

  const timer = state.activeTimer;
  const timerElapsedSeconds = timer
    ? Math.max(0, Math.floor((now.getTime() - new Date(timer.startedAt).getTime()) / 1000))
    : 0;

  const groupedHistory = useMemo(() => {
    const map = new Map<string, typeof state.sessions>();
    for (const session of state.sessions) {
      const key = sessionDateKey(session);
      const list = map.get(key) ?? [];
      list.push(session);
      map.set(key, list);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [state.sessions]);

  const cardCls = isLight
    ? 'rounded-2xl border border-black/5 bg-white p-4'
    : 'rounded-2xl border border-white/5 bg-white/[0.03] p-4';
  const inputCls = isLight
    ? 'w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-[#c6a667] focus:outline-none'
    : 'w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white focus:border-[#c6a667] focus:outline-none';

  /* ===== Pod-prikazi ===== */

  const renderToday = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <StatCard label="Danas" value={formatMinutes(stats.todayMinutes)} isLight={isLight} />
        <StatCard label="Nedelja" value={formatMinutes(stats.weekMinutes)} isLight={isLight} />
        <StatCard label="Streak" value={`${stats.streak}`} sub={stats.streak === 1 ? 'dan' : 'dana'} isLight={isLight} />
      </div>

      <div className={cardCls}>
        <div className="mb-3 flex items-center justify-between">
          <span className={`text-xs font-semibold ${isLight ? 'text-stone-700' : 'text-white/80'}`}>
            Dnevni cilj
          </span>
          <span className="text-xs font-bold text-[#c6a667]">
            {stats.todayMinutes} / {state.targets.dailyMinutes} min
          </span>
        </div>
        <ProgressBar percent={stats.dailyPercent} isLight={isLight} />
        <div className="mt-4 mb-2 flex items-center justify-between">
          <span className={`text-xs font-semibold ${isLight ? 'text-stone-700' : 'text-white/80'}`}>
            Nedelni cilj
          </span>
          <span className="text-xs font-bold text-[#c6a667]">
            {stats.weekMinutes} / {state.targets.weeklyMinutes} min
          </span>
        </div>
        <ProgressBar percent={stats.weeklyPercent} isLight={isLight} />
      </div>

      {/* Tajmer */}
      <div className={cardCls}>
        <p className={`mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
          Sesija učenja
        </p>

        {activeSubjects.length === 0 ? (
          <p className={`text-xs ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
            Prvo dodaj predmet (tab «Predmeti»), pa pokreni tajmer.
          </p>
        ) : (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {activeSubjects.map((s) => {
              const isActive = selectedSubject === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    haptic.lightTap();
                    setSelectedSubject(isActive ? null : s.id);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? 'border-[#c6a667] bg-[#c6a667]/15 text-[#c6a667]'
                      : isLight
                        ? 'border-stone-200 bg-white text-stone-600'
                        : 'border-white/10 bg-white/[0.03] text-white/60'
                  }`}
                >
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: s.color }} />
                  {s.name}
                </button>
              );
            })}
          </div>
        )}

        <input
          className={`${inputCls} mb-3`}
          placeholder="Napomena (opciono)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
        />

        {timer ? (
          <div className="space-y-3">
            <div
              className={`rounded-xl py-5 text-center font-mono text-4xl font-bold tracking-wider ${
                isLight ? 'bg-stone-50 text-stone-900' : 'bg-white/[0.04] text-white'
              }`}
            >
              {formatClock(timerElapsedSeconds)}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  haptic.mediumClick();
                  actions.stopTimer();
                  setNote('');
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#c6a667] py-3 text-sm font-bold text-[#14120e] active:scale-[0.98]"
              >
                <Check className="w-4 h-4" /> Završi i sačuvaj
              </button>
              <button
                onClick={() => {
                  haptic.lightTap();
                  actions.discardTimer();
                  setNote('');
                }}
                className={`rounded-xl px-4 py-3 text-sm font-medium ${
                  isLight ? 'bg-stone-100 text-stone-500' : 'bg-white/5 text-white/40'
                }`}
              >
                Odbaci
              </button>
            </div>
          </div>
        ) : (
          <button
            disabled={activeSubjects.length === 0}
            onClick={() => {
              haptic.mediumClick();
              actions.startTimer({ subjectId: selectedSubject, note, kind: 'study' });
              setNote('');
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#c6a667] py-3 text-sm font-bold text-[#14120e] active:scale-[0.98] disabled:opacity-40"
          >
            <Play className="w-4 h-4" /> Pokreni sesiju
          </button>
        )}
      </div>
    </div>
  );

  const renderFocus = () => {
    const p = state.pomodoroState;
    const phaseLabel =
      p.phase === 'focus' ? 'Fokus' : p.phase === 'shortBreak' ? 'Kratka pauza' : 'Duga pauza';
    const totalSeconds =
      (p.phase === 'focus'
        ? state.pomodoro.focusMinutes
        : p.phase === 'shortBreak'
          ? state.pomodoro.shortBreakMinutes
          : state.pomodoro.longBreakMinutes) * 60;
    const remaining = Math.max(0, pomodoroRemaining);
    const elapsed = Math.max(0, totalSeconds - remaining);
    const percent = totalSeconds > 0 ? (elapsed / totalSeconds) * 100 : 0;
    // Trajanje faza se ne menja dok je faza u toku (aktivna ili pauzirana).
    const phaseInProgress = p.running || p.phaseStartedAt !== null || p.pausedRemainingSeconds !== null;

    return (
      <div className="space-y-4">
        <div className={cardCls}>
          <div className="mb-4 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#c6a667]">
              {p.phase === 'focus' ? <Flame className="w-4 h-4" /> : <Coffee className="w-4 h-4" />}
              {phaseLabel}
            </span>
            <span className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
              ciklus {p.completedCycles} / {state.pomodoro.cyclesBeforeLongBreak}
            </span>
          </div>

          <div
            className={`rounded-2xl py-8 text-center font-mono text-5xl font-bold tracking-wider ${
              isLight ? 'bg-stone-50 text-stone-900' : 'bg-white/[0.04] text-white'
            }`}
          >
            {formatClock(remaining)}
          </div>

          <div className="mt-4">
            <ProgressBar percent={percent} isLight={isLight} />
          </div>

          <div className="mt-4 flex gap-2">
            {p.running ? (
              <button
                onClick={() => {
                  haptic.lightTap();
                  const current = new Date();
                  setNow(current);
                  actions.pausePomodoro(current);
                }}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold ${
                  isLight ? 'bg-stone-100 text-stone-700' : 'bg-white/5 text-white/70'
                }`}
              >
                <Pause className="w-4 h-4" /> Pauza
              </button>
            ) : (
              <button
                onClick={() => {
                  haptic.mediumClick();
                  const current = new Date();
                  setNow(current);
                  actions.startPomodoro(current);
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#c6a667] py-3 text-sm font-bold text-[#14120e] active:scale-[0.98]"
              >
                <Play className="w-4 h-4" />{' '}
                {p.phaseStartedAt ? 'Nastavi' : p.phase === 'focus' ? 'Pokreni fokus' : 'Pokreni pauzu'}
              </button>
            )}
            <button
              onClick={() => {
                haptic.lightTap();
                const current = new Date();
                setNow(current);
                actions.skipPomodoro(current);
              }}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium ${
                isLight ? 'bg-stone-100 text-stone-500' : 'bg-white/5 text-white/40'
              }`}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className={cardCls}>
          <p className={`mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
            Trajanje faza (min)
          </p>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['focusMinutes', 'Fokus'],
                ['shortBreakMinutes', 'Kratka'],
                ['longBreakMinutes', 'Duga'],
                ['cyclesBeforeLongBreak', 'Ciklusi'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block">
                <span className={`mb-1 block text-[10px] ${isLight ? 'text-stone-500' : 'text-white/40'}`}>{label}</span>
                <input
                  type="number"
                  min={1}
                  max={key === 'cyclesBeforeLongBreak' ? 12 : 180}
                  className={`${inputCls} disabled:cursor-not-allowed disabled:opacity-50`}
                  disabled={phaseInProgress}
                  value={state.pomodoro[key]}
                  onChange={(e) => actions.setPomodoro({ [key]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderSubjects = () => <SubjectsPanel isLight={isLight} cardCls={cardCls} inputCls={inputCls} state={state} actions={actions} subjectMinutes={subjectMinutes} sessions={state.sessions} />;

  const renderHistory = () => (
    <div className="space-y-4">
      {groupedHistory.length === 0 && (
        <p className={`text-center text-xs ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
          Još nema zabeleženih sesija.
        </p>
      )}

      {groupedHistory.map(([date, sessions]) => {
        const total = sessions.reduce((sum, s) => sum + s.minutes, 0);
        return (
          <div key={date} className={cardCls}>
            <div className="mb-2 flex items-center justify-between">
              <span className={`text-xs font-semibold ${isLight ? 'text-stone-700' : 'text-white/80'}`}>
                {date === toLocalDateKey() ? 'Danas' : date}
              </span>
              <span className="text-xs font-bold text-[#c6a667]">{formatMinutes(total)}</span>
            </div>
            <div className="space-y-1.5">
              {sessions.map((s) => {
                const subject = subjectById(s.subjectId);
                return (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                      isLight ? 'bg-stone-50' : 'bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: subject?.color ?? '#6b675f' }} />
                      <div className="min-w-0">
                        <p className={`truncate text-xs font-medium ${isLight ? 'text-stone-800' : 'text-white/80'}`}>
                          {subject?.name ?? 'Bez predmeta'}
                        </p>
                        <p className={`truncate text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                          {s.note || new Date(s.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <KindBadge kind={s.kind} isLight={isLight} />
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#c6a667]">{formatMinutes(s.minutes)}</span>
                      <button
                        onClick={() => {
                          haptic.lightTap();
                          actions.deleteSession(s.id);
                        }}
                        className={`rounded p-1 ${isLight ? 'text-stone-300 hover:text-[#c24b3e]' : 'text-white/20 hover:text-[#c24b3e]'}`}
                        aria-label="Obriši sesiju"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderTargets = () => (
    <div className={cardCls}>
      <p className={`mb-3 flex items-center gap-2 text-xs font-semibold ${isLight ? 'text-stone-700' : 'text-white/80'}`}>
        <Target className="w-4 h-4 text-[#c6a667]" /> Ciljevi učenja
      </p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className={`mb-1 block text-[10px] ${isLight ? 'text-stone-500' : 'text-white/40'}`}>Dnevno (min)</span>
          <input
            type="number"
            min={0}
            max={1440}
            className={inputCls}
            value={state.targets.dailyMinutes}
            onChange={(e) => actions.setTargets({ dailyMinutes: Number(e.target.value) })}
          />
        </label>
        <label className="block">
          <span className={`mb-1 block text-[10px] ${isLight ? 'text-stone-500' : 'text-white/40'}`}>Nedeljno (min)</span>
          <input
            type="number"
            min={0}
            max={10080}
            className={inputCls}
            value={state.targets.weeklyMinutes}
            onChange={(e) => actions.setTargets({ weeklyMinutes: Number(e.target.value) })}
          />
        </label>
      </div>
      <p className={`mt-3 text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
        Podaci ostaju na uređaju (lokalno) — backup ih uključuje.
      </p>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className={`font-heading text-2xl ${isLight ? 'text-stone-900' : 'text-white'}`}>Study</h1>
          <p className={`text-xs ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
            Učenje i fokus — sve lokalno, bez naloga
          </p>
        </div>
        <div className="flex items-center gap-2">
          {stats.activeSessions > 0 && (
            <span className="flex items-center gap-1 rounded-full bg-[#c67a2e]/15 px-2.5 py-1 text-[10px] font-bold text-[#c67a2e]">
              <Clock className="w-3 h-3" /> {stats.activeSessions}
            </span>
          )}
          <button
            onClick={() => {
              haptic.lightTap();
              setTab('targets');
            }}
            className={`rounded-xl p-2 ${isLight ? 'bg-stone-100 text-stone-500' : 'bg-white/5 text-white/40'}`}
            aria-label="Postavke učenja"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub tabs */}
      <div className="tab-group overflow-x-auto">
        {SUB_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              haptic.lightTap();
              setTab(t.id);
            }}
            className={`tab-item whitespace-nowrap ${tab === t.id ? 'active' : ''}`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {tab === 'today' && renderToday()}
      {tab === 'focus' && renderFocus()}
      {tab === 'subjects' && renderSubjects()}
      {tab === 'history' && renderHistory()}
      {tab === 'targets' && renderTargets()}
    </div>
  );
};

/* ===== Panel za predmete ===== */

const SubjectsPanel: React.FC<{
  isLight: boolean;
  cardCls: string;
  inputCls: string;
  state: ReturnType<typeof useStudy>['state'];
  actions: ReturnType<typeof useStudy>['actions'];
  subjectMinutes: (sessions: ReturnType<typeof useStudy>['state']['sessions'], id: string | null) => number;
  sessions: ReturnType<typeof useStudy>['state']['sessions'];
}> = ({ isLight, cardCls, inputCls, state, actions, subjectMinutes, sessions }) => {
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(STUDY_COLORS[0]);
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    haptic.mediumClick();
    actions.addSubject({ name: trimmed, color });
    setName('');
    setColor(STUDY_COLORS[0]);
  };

  return (
    <div className="space-y-4">
      <div className={cardCls}>
        <p className={`mb-3 flex items-center gap-2 text-xs font-semibold ${isLight ? 'text-stone-700' : 'text-white/80'}`}>
          <Plus className="w-4 h-4 text-[#c6a667]" /> Novi predmet
        </p>
        <input
          className={inputCls}
          placeholder="npr. Matematika, OET, Engleski…"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {STUDY_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => {
                haptic.lightTap();
                setColor(c);
              }}
              className={`h-7 w-7 rounded-full transition ${color === c ? 'ring-2 ring-offset-2 ring-[#c6a667]' : ''} ${
                isLight ? 'ring-offset-white' : 'ring-offset-[#0b0a09]'
              }`}
              style={{ background: c }}
              aria-label={`Boja ${c}`}
            />
          ))}
        </div>
        <button
          onClick={submit}
          disabled={!name.trim()}
          className="mt-3 w-full rounded-xl bg-[#c6a667] py-2.5 text-sm font-bold text-[#14120e] active:scale-[0.98] disabled:opacity-40"
        >
          Dodaj predmet
        </button>
      </div>

      {state.subjects.length === 0 && (
        <p className={`text-center text-xs ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
          Još nema predmeta.
        </p>
      )}

      {state.subjects.map((subject: StudySubject) => {
        const total = subjectMinutes(sessions, subject.id);
        return (
          <div key={subject.id} className={`${cardCls} ${subject.archived ? 'opacity-50' : ''}`}>
            {editing === subject.id ? (
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  value={editName}
                  maxLength={60}
                  onChange={(e) => setEditName(e.target.value)}
                />
                <button
                  onClick={() => {
                    if (editName.trim()) actions.updateSubject(subject.id, { name: editName.trim() });
                    setEditing(null);
                  }}
                  className="rounded-xl bg-[#c6a667] px-3 text-sm font-bold text-[#14120e]"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: subject.color }} />
                  <div className="min-w-0">
                    <p className={`truncate text-sm font-medium ${isLight ? 'text-stone-900' : 'text-white'}`}>
                      {subject.name}
                    </p>
                    <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                      {formatMinutes(total)} ukupno
                      {subject.archived ? ' · arhivirano' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => {
                      haptic.lightTap();
                      setEditing(subject.id);
                      setEditName(subject.name);
                    }}
                    className={`rounded-lg px-2 py-1 text-[10px] font-medium ${
                      isLight ? 'bg-stone-100 text-stone-500' : 'bg-white/5 text-white/40'
                    }`}
                  >
                    Izmeni
                  </button>
                  <button
                    onClick={() => {
                      haptic.lightTap();
                      actions.updateSubject(subject.id, { archived: !subject.archived });
                    }}
                    className={`rounded-lg px-2 py-1 text-[10px] font-medium ${
                      isLight ? 'bg-stone-100 text-stone-500' : 'bg-white/5 text-white/40'
                    }`}
                  >
                    {subject.archived ? 'Vrati' : 'Arhiviraj'}
                  </button>
                  <button
                    onClick={() => {
                      haptic.mediumClick();
                      actions.deleteSubject(subject.id);
                    }}
                    className={`rounded-lg p-1.5 ${isLight ? 'text-stone-300 hover:text-[#c24b3e]' : 'text-white/20 hover:text-[#c24b3e]'}`}
                    aria-label="Obriši predmet"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};