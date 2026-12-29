import React, { useMemo, useState } from 'react';
import type { Category, FitnessEntry, Task } from '../types';
import type { HouseState } from '../house/types';
import { getMonthGrid } from '../utils/taskHelpers';
import {
  CALENDAR_SOURCES,
  CALENDAR_SOURCE_COLOR,
  CALENDAR_SOURCE_LABEL,
  buildCalendarEvents,
  eventsByDay,
  filterBySources,
  sourceCounts,
  workoutSummary,
  type CalendarSource,
} from '../house/calendarBridge';
import { iso } from '../house/dates';
import { CheckCircle2, ChevronLeft, ChevronRight, Circle, Clock, Dumbbell } from 'lucide-react';

interface FullCalendarProps {
  tasks: Task[];
  categories: Category[];
  theme: 'dark' | 'light';
  onEditTask: (task: Task) => void;
  onToggleComplete: (taskId: string) => void;
  /** Kuća (Faza 2: Kalendar) — smene na istoj vremenskoj liniji */
  house?: HouseState | null;
  onToggleHouseShift?: (taskId: string, key: string) => void;
  /** Fitnes (Faza 2: Kalendar) — trening zapisi */
  workouts?: FitnessEntry[];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const PRIORITY_DOT: Record<string, string> = {
  urgent: 'bg-[#c24b3e]',
  high: 'bg-[#c6a667]',
  medium: 'bg-[#6e8ca0]',
  low: 'bg-[#7f9c78]',
};

const EMPTY_WORKOUTS: FitnessEntry[] = [];

export const FullCalendar: React.FC<FullCalendarProps> = ({
  tasks,
  theme,
  onEditTask,
  onToggleComplete,
  house = null,
  onToggleHouseShift,
  workouts = EMPTY_WORKOUTS,
}) => {
  const isLight = theme === 'light';
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [activeSources, setActiveSources] = useState<CalendarSource[]>([...CALENDAR_SOURCES]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const grid = getMonthGrid(year, month);
  const today = new Date();
  const todayStr = iso(today);
  const selectedKey = selectedDate ? iso(selectedDate) : null;
  const monthName = currentDate.toLocaleDateString('en', { month: 'long', year: 'numeric' });

  // Svi izvori (lični zadaci + kućne smene + treninzi) za vidljivi mesec (+ izabrani dan)
  const events = useMemo(() => {
    const monthStart = new Date(year, month, 1);
    const monthEnd = new Date(year, month + 1, 0);
    let from = monthStart;
    let to = monthEnd;
    if (selectedDate) {
      if (selectedDate < monthStart) from = selectedDate;
      if (selectedDate > monthEnd) to = selectedDate;
    }
    return buildCalendarEvents({ tasks, house, workouts, from, to });
  }, [tasks, house, workouts, year, month, selectedDate]);

  const visibleEvents = useMemo(
    () => filterBySources(events, activeSources),
    [events, activeSources],
  );
  const eventsByDate = useMemo(() => eventsByDay(visibleEvents), [visibleEvents]);

  const monthCounts = useMemo(() => {
    const fromKey = iso(new Date(year, month, 1));
    const toKey = iso(new Date(year, month + 1, 0));
    return sourceCounts(visibleEvents.filter((e) => e.date >= fromKey && e.date <= toKey));
  }, [visibleEvents, year, month]);

  const selectedEvents = selectedKey ? eventsByDate.get(selectedKey) ?? [] : [];
  const totalMonth = monthCounts.task + monthCounts.house + monthCounts.workout;
  const allActive = activeSources.length === CALENDAR_SOURCES.length;

  const goToPrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const goToNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const goToToday = () => {
    setCurrentDate(new Date());
    setSelectedDate(new Date());
  };

  const toggleSource = (source: CalendarSource) => {
    setActiveSources((prev) =>
      prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source],
    );
  };

  const renderSourcePill = (source: CalendarSource) => (
    <span
      className="text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full"
      style={{
        color: CALENDAR_SOURCE_COLOR[source],
        backgroundColor: `${CALENDAR_SOURCE_COLOR[source]}1f`,
      }}
    >
      {source === 'task' ? 'Task' : source === 'house' ? 'House' : 'Workout'}
    </span>
  );

  return (
    <div className="space-y-4">
      {/* Calendar Header */}
      <div className="flex items-center justify-between">
        <h3 className={`text-sm font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
          {monthName}
        </h3>
        <div className="flex items-center gap-2">
          <button
            onClick={goToToday}
            className={`text-[10px] px-2 py-1 rounded-lg font-medium ${
              isLight ? 'bg-stone-100 text-stone-600 hover:bg-stone-200' : 'bg-white/5 text-white/50 hover:bg-white/10'
            }`}
          >
            Today
          </button>
          <button
            onClick={goToPrevMonth}
            aria-label="Previous month"
            className={`p-1.5 rounded-lg ${isLight ? 'text-stone-400 hover:bg-stone-100' : 'text-white/30 hover:bg-white/5'}`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={goToNextMonth}
            aria-label="Next month"
            className={`p-1.5 rounded-lg ${isLight ? 'text-stone-400 hover:bg-stone-100' : 'text-white/30 hover:bg-white/5'}`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Source filter chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveSources([...CALENDAR_SOURCES])}
          className={`text-[10px] px-2.5 py-1 rounded-full font-semibold border transition-colors cursor-pointer ${
            allActive
              ? isLight
                ? 'bg-stone-800 text-white border-stone-800'
                : 'bg-white text-black border-white'
              : isLight
                ? 'bg-white text-stone-500 border-stone-200 hover:bg-stone-100'
                : 'bg-white/5 text-white/50 border-white/10 hover:bg-white/10'
          }`}
        >
          All · {totalMonth}
        </button>
        {CALENDAR_SOURCES.map((source) => {
          const active = activeSources.includes(source);
          return (
            <button
              key={source}
              type="button"
              onClick={() => toggleSource(source)}
              className={`inline-flex items-center gap-1.5 text-[10px] px-2.5 py-1 rounded-full font-semibold border transition-colors cursor-pointer ${
                active
                  ? isLight
                    ? 'bg-white text-stone-700 border-stone-300'
                    : 'bg-white/10 text-white border-white/20'
                  : isLight
                    ? 'bg-transparent text-stone-400 border-stone-200 line-through'
                    : 'bg-transparent text-white/30 border-white/10 line-through'
              }`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: CALENDAR_SOURCE_COLOR[source], opacity: active ? 1 : 0.4 }}
              />
              {CALENDAR_SOURCE_LABEL[source]} · {monthCounts[source]}
            </button>
          );
        })}
      </div>

      {/* Weekday Headers */}
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map(day => (
          <div key={day} className={`text-center text-[10px] font-semibold py-1 ${
            isLight ? 'text-stone-400' : 'text-white/30'
          }`}>
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1">
        {grid.map((date, i) => {
          if (!date) return <div key={`empty-${i}`} />;

          const dateKey = iso(date);
          const isToday = dateKey === todayStr;
          const isSelected = selectedKey === dateKey;
          const dayEvents = eventsByDate.get(dateKey) ?? [];
          const isCurrentMonth = date.getMonth() === month;

          return (
            <button
              key={dateKey}
              onClick={() => setSelectedDate(date)}
              className={`relative flex flex-col items-center py-2 rounded-xl transition-all ${
                isSelected
                  ? 'bg-[#c6a667]/20 ring-1 ring-[#c6a667]'
                  : isToday
                  ? isLight ? 'bg-stone-100' : 'bg-white/5'
                  : isCurrentMonth
                  ? isLight ? 'hover:bg-stone-50' : 'hover:bg-white/[0.02]'
                  : 'opacity-30'
              }`}
            >
              <span className={`text-xs font-semibold ${
                isToday ? 'text-[#c6a667]' : isSelected ? 'text-[#c6a667]' : isLight ? 'text-stone-700' : 'text-white/70'
              }`}>
                {date.getDate()}
              </span>

              {/* Event dots — boja po izvoru (zadatak / kuća / trening) */}
              {dayEvents.length > 0 && (
                <div className="flex gap-0.5 mt-1">
                  {dayEvents.slice(0, 4).map((event) => (
                    <span
                      key={event.id}
                      className={`w-1 h-1 rounded-full ${event.completed ? 'opacity-40' : ''}`}
                      style={{ backgroundColor: CALENDAR_SOURCE_COLOR[event.source] }}
                    />
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Day Events */}
      {selectedDate && (
        <div className={`rounded-2xl border p-4 ${isLight ? 'bg-white border-stone-200' : 'bg-[#1a1a1f] border-white/10'}`}>
          <div className="flex items-center justify-between mb-3">
            <h4 className={`text-xs font-semibold ${isLight ? 'text-stone-700' : 'text-white/70'}`}>
              {selectedDate.toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' })}
            </h4>
            <span className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
              {selectedEvents.length} event{selectedEvents.length !== 1 ? 's' : ''}
            </span>
          </div>

          {selectedEvents.length === 0 ? (
            <p className={`text-center py-4 text-[11px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
              No events scheduled
            </p>
          ) : (
            <div className="space-y-2">
              {selectedEvents.map((event) => {
                if (event.source === 'task' && event.task) {
                  const task = event.task;
                  return (
                    <div
                      key={event.id}
                      onClick={() => onEditTask(task)}
                      className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-colors ${
                        isLight ? 'hover:bg-stone-50' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        aria-label={task.completed ? 'Mark task as not done' : 'Mark task as done'}
                        onClick={(e) => { e.stopPropagation(); onToggleComplete(task.id); }}
                        className="shrink-0"
                      >
                        {task.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-[#7f9c78]" />
                        ) : (
                          <Circle className={`w-4 h-4 ${isLight ? 'text-stone-300' : 'text-white/20'}`} />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-medium truncate ${task.completed ? 'line-through opacity-50' : isLight ? 'text-stone-800' : 'text-white/90'}`}>
                          {task.title}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className={`w-1.5 h-1.5 rounded-full ${PRIORITY_DOT[task.priority] || 'bg-stone-400'}`} />
                          <span className={`text-[9px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                            {task.priority}
                          </span>
                          {event.time && (
                            <span className={`text-[9px] inline-flex items-center gap-1 ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                              <Clock className="w-2.5 h-2.5" /> {event.time}
                            </span>
                          )}
                          {renderSourcePill('task')}
                        </div>
                      </div>
                    </div>
                  );
                }

                if (event.source === 'house') {
                  return (
                    <div key={event.id} className="flex items-center gap-3 p-2.5 rounded-xl">
                      <button
                        type="button"
                        aria-label={event.completed ? 'Mark shift as not done' : 'Mark shift as done'}
                        disabled={!onToggleHouseShift || !event.houseTaskId || !event.houseShiftKey}
                        onClick={() => {
                          if (event.houseTaskId && event.houseShiftKey) {
                            onToggleHouseShift?.(event.houseTaskId, event.houseShiftKey);
                          }
                        }}
                        className="shrink-0 disabled:opacity-40"
                      >
                        {event.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-[#7f9c78]" />
                        ) : (
                          <Circle className={`w-4 h-4 ${isLight ? 'text-stone-300' : 'text-white/20'}`} />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-medium truncate ${event.completed ? 'line-through opacity-50' : isLight ? 'text-stone-800' : 'text-white/90'}`}>
                          {event.title}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className={`text-[9px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                            {event.houseAssigneeEmoji} {event.houseAssigneeName}
                          </span>
                          {event.time && (
                            <span className={`text-[9px] inline-flex items-center gap-1 ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                              <Clock className="w-2.5 h-2.5" /> {event.time}
                            </span>
                          )}
                          {renderSourcePill('house')}
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={event.id} className="flex items-center gap-3 p-2.5 rounded-xl">
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${CALENDAR_SOURCE_COLOR.workout}1f` }}
                    >
                      <Dumbbell className="w-3.5 h-3.5" style={{ color: CALENDAR_SOURCE_COLOR.workout }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-medium truncate ${isLight ? 'text-stone-800' : 'text-white/90'}`}>
                        {event.title}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        {event.workout && (
                          <span className={`text-[9px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                            {workoutSummary(event.workout)}
                          </span>
                        )}
                        {renderSourcePill('workout')}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
