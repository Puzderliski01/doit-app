import React, { useState } from 'react';
import { Task, Category, Priority } from '../types';
import { 
  Flame, 
  CalendarClock, 
  Users, 
  Coffee, 
  Plus, 
  Check, 
  Clock, 
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { motion } from 'motion/react';
import { haptic } from '../utils/haptics';
import { formatDeadlineRelative } from '../utils/dateHelpers';
import {
  QUADRANT_LABELS,
  buildSmartPrioritySuggestions,
  type SmartPrioritySuggestion,
} from '../features/ai/smartPriorities';

interface EisenhowerMatrixProps {
  tasks: Task[];
  categories: Category[];
  theme: 'dark' | 'light';
  onToggleComplete: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onMoveQuadrant: (task: Task, isUrgent: boolean, isImportant: boolean, priority: Priority) => void;
  onOpenNewTask: () => void;
}

export const EisenhowerMatrix: React.FC<EisenhowerMatrixProps> = ({
  tasks,
  categories,
  theme,
  onToggleComplete,
  onEditTask,
  onMoveQuadrant,
  onOpenNewTask
}) => {
  const isLight = theme === 'light';
  const [suggestions, setSuggestions] = useState<SmartPrioritySuggestion[] | null>(null);
  const [smartNote, setSmartNote] = useState<string | null>(null);

  const pendingTasks = tasks.filter(t => !t.completed);

  const handleSmartFill = () => {
    haptic.lightTap();
    const next = buildSmartPrioritySuggestions(tasks);
    setSuggestions(next);
    setSmartNote(
      next.length === 0
        ? 'Matrica je već usklađena sa rokovima i navikama.'
        : `${next.length} ${next.length === 1 ? 'predlog' : 'predloga'} za automatski raspored.`,
    );
  };

  const applyAllSmart = () => {
    if (!suggestions || suggestions.length === 0) return;
    haptic.mediumClick();
    const byId = new Map(tasks.map(t => [t.id, t]));
    for (const s of suggestions) {
      const task = byId.get(s.taskId);
      if (task) onMoveQuadrant(task, s.isUrgent, s.isImportant, s.priority);
    }
    setSuggestions(null);
    setSmartNote(`Primenjeno: ${suggestions.length} ${suggestions.length === 1 ? 'zadatak' : 'zadataka'}.`);
  };

  // Quadrant 1: Urgent & Important (Do First)
  const q1Tasks = pendingTasks.filter(t => t.priority === 'urgent' || (t.isUrgent && t.isImportant));
  
  // Quadrant 2: Important, Not Urgent (Schedule)
  const q2Tasks = pendingTasks.filter(t => (t.priority === 'high' || t.isImportant) && !q1Tasks.includes(t));
  
  // Quadrant 3: Urgent, Not Important (Delegate)
  const q3Tasks = pendingTasks.filter(t => (t.priority === 'medium' || t.isUrgent) && !q1Tasks.includes(t) && !q2Tasks.includes(t));
  
  // Quadrant 4: Not Urgent & Not Important (Eliminate / Backlog)
  const q4Tasks = pendingTasks.filter(t => !q1Tasks.includes(t) && !q2Tasks.includes(t) && !q3Tasks.includes(t));

  const quadrants = [
    {
      id: 'q1',
      title: 'Do First (Urgent & Important)',
      subtitle: 'Immediate critical deadlines & crisis mitigation',
      icon: <Flame className="w-5 h-5 text-[#c24b3e]" />,
      tasks: q1Tasks,
      borderClass: isLight ? 'border-[#c24b3e]/25 bg-[#c24b3e]/[0.06]' : 'border-[#c24b3e]/20 bg-white/[0.03]',
      badgeClass: isLight ? 'bg-[#c24b3e]/12 text-[#a83a2e] border-[#c24b3e]/25' : 'bg-[#c24b3e]/10 text-[#c24b3e] border-[#c24b3e]/30',
      isUrgent: true,
      isImportant: true,
      defaultPriority: 'urgent' as Priority
    },
    {
      id: 'q2',
      title: 'Schedule (Important & Not Urgent)',
      subtitle: 'Strategic architecture, deep work & personal goals',
      icon: <CalendarClock className="w-5 h-5 text-[#c6a667]" />,
      tasks: q2Tasks,
      borderClass: isLight ? 'border-[#c6a667]/30 bg-[#c6a667]/[0.08]' : 'border-[#c6a667]/20 bg-white/[0.03]',
      badgeClass: isLight ? 'bg-[#c6a667]/15 text-[#7a6233] border-[#c6a667]/30' : 'bg-[#c6a667]/10 text-[#c6a667] border-[#c6a667]/30',
      isUrgent: false,
      isImportant: true,
      defaultPriority: 'high' as Priority
    },
    {
      id: 'q3',
      title: 'Delegate (Urgent & Not Important)',
      subtitle: 'Quick operational tasks, requests & interruptions',
      icon: <Users className="w-5 h-5 text-[#6e8ca0]" />,
      tasks: q3Tasks,
      borderClass: isLight ? 'border-[#6e8ca0]/25 bg-[#6e8ca0]/[0.06]' : 'border-[#6e8ca0]/20 bg-white/[0.03]',
      badgeClass: isLight ? 'bg-[#6e8ca0]/12 text-[#52707f] border-[#6e8ca0]/25' : 'bg-[#6e8ca0]/10 text-[#6e8ca0] border-[#6e8ca0]/30',
      isUrgent: true,
      isImportant: false,
      defaultPriority: 'medium' as Priority
    },
    {
      id: 'q4',
      title: 'Backlog / Relax (Not Urgent & Low Priority)',
      subtitle: 'Routine errands, low-impact chores & leisure',
      icon: <Coffee className="w-5 h-5 text-[#7f9c78]" />,
      tasks: q4Tasks,
      borderClass: isLight ? 'border-[#7f9c78]/25 bg-[#7f9c78]/[0.06]' : 'border-[#7f9c78]/20 bg-white/[0.03]',
      badgeClass: isLight ? 'bg-[#7f9c78]/12 text-[#5f7c58] border-[#7f9c78]/25' : 'bg-[#7f9c78]/10 text-[#7f9c78] border-[#7f9c78]/30',
      isUrgent: false,
      isImportant: false,
      defaultPriority: 'low' as Priority
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl border transition-all ${
        isLight 
          ? 'bg-white border-stone-200' 
          : 'bg-[#191817] border-white/[0.08]'
      }`}>
        <div>
          <div className={`text-[11px] uppercase tracking-[0.2em] font-bold mb-1 ${
            isLight ? 'text-stone-400' : 'text-white/40'
          }`}>Strategic Framework</div>
          <h2 className={`font-heading text-xl sm:text-2xl font-medium tracking-tight flex items-center gap-2 ${
            isLight ? 'text-stone-900' : 'text-white'
          }`}>
            <span>Eisenhower Decision</span>
            <span className="text-[#c6a667]">Matrix</span>
          </h2>
          <p className={`text-xs sm:text-sm mt-1 max-w-xl ${
            isLight ? 'text-stone-600' : 'text-white/50'
          }`}>
            Categorize cognitive load by urgency and strategic impact to unlock high-leverage flow states.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            onClick={handleSmartFill}
            className={`flex items-center gap-2 px-4 py-2.5 font-semibold rounded-full text-xs sm:text-sm active:scale-95 transition-all cursor-pointer border ${
              isLight
                ? 'border-[#c6a667]/40 text-[#7a6233] hover:bg-[#c6a667]/10'
                : 'border-[#c6a667]/30 text-[#c6a667] hover:bg-[#c6a667]/10'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Pametni prioriteti</span>
          </button>
          <button
            onClick={() => { haptic.mediumClick(); onOpenNewTask(); }}
            className={`flex items-center gap-2 px-6 py-2.5 font-semibold rounded-full text-xs sm:text-sm active:scale-95 transition-all cursor-pointer ${
              isLight 
                ? 'bg-[#c6a667] text-[#14120e] hover:bg-[#b8985c]' 
                : 'bg-[#c6a667] text-[#14120e] hover:bg-[#d0b078]'
            }`}
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Add Matrix Task</span>
          </button>
        </div>
      </div>

      {/* Smart priorities preview (Faza 4 / 2) */}
      {(smartNote || (suggestions && suggestions.length > 0)) && (
        <div className={`rounded-2xl border p-4 space-y-3 ${
          isLight ? 'bg-white border-stone-200' : 'bg-[#191817] border-white/[0.08]'
        }`}>
          {smartNote && (
            <p className={`text-xs font-medium ${isLight ? 'text-stone-600' : 'text-white/60'}`}>{smartNote}</p>
          )}
          {suggestions && suggestions.length > 0 && (
            <>
              <ul className="space-y-1.5">
                {suggestions.slice(0, 8).map(s => (
                  <li key={s.taskId} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`text-xs font-medium truncate ${isLight ? 'text-stone-900' : 'text-white/85'}`}>
                        {s.title}
                      </p>
                      <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/35'}`}>
                        {QUADRANT_LABELS[s.quadrant]} · {s.priority} · {s.reason}
                      </p>
                    </div>
                    <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      isLight ? 'bg-[#c6a667]/15 text-[#7a6233]' : 'bg-[#c6a667]/10 text-[#c6a667]'
                    }`}>
                      Q{s.quadrant}
                    </span>
                  </li>
                ))}
              </ul>
              {suggestions.length > 8 && (
                <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                  + još {suggestions.length - 8}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  onClick={applyAllSmart}
                  className="px-4 py-2 rounded-full text-xs font-semibold bg-[#c6a667] text-[#14120e] hover:bg-[#d0b078] active:scale-95 transition-all cursor-pointer"
                >
                  Primeni sve ({suggestions.length})
                </button>
                <button
                  onClick={() => { setSuggestions(null); setSmartNote(null); }}
                  className={`px-4 py-2 rounded-full text-xs font-medium cursor-pointer ${
                    isLight ? 'text-stone-500 hover:bg-stone-100' : 'text-white/40 hover:bg-white/5'
                  }`}
                >
                  Otkaži
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* 2x2 Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {quadrants.map((quad) => (
          <div
            key={quad.id}
            className={`rounded-3xl border p-6 flex flex-col min-h-[340px] transition-all liquid-glass-card ${
              isLight 
                ? `${quad.borderClass}` 
                : `${quad.borderClass}`
            }`}
          >
            {/* Quadrant Header */}
            <div className={`flex items-start justify-between gap-3 mb-4 pb-3.5 border-b ${
              isLight ? 'border-stone-200/80' : 'border-white/10'
            }`}>
              <div className="flex items-center gap-3.5">
                <div className={`p-2.5 rounded-2xl border shadow-sm ${
                  isLight ? 'bg-white border-stone-200' : 'bg-white/5 border-white/10'
                }`}>
                  {quad.icon}
                </div>
                <div>
                  <h3 className={`font-semibold text-sm sm:text-base tracking-tight ${
                    isLight ? 'text-stone-900' : 'text-white'
                  }`}>{quad.title}</h3>
                  <p className={`text-[11px] ${isLight ? 'text-stone-500' : 'text-white/40'}`}>{quad.subtitle}</p>
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${quad.badgeClass}`}>
                {quad.tasks.length}
              </span>
            </div>

            {/* Tasks in Quadrant */}
            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-96 pr-1">
              {quad.tasks.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center py-10 text-center">
                  <div className={`w-10 h-10 rounded-full border flex items-center justify-center mb-2 ${
                    isLight ? 'bg-stone-100 border-stone-200 text-stone-400' : 'bg-white/5 border-white/10 text-white/30'
                  }`}>
                    <Check className="w-5 h-5" />
                  </div>
                  <p className={`text-xs font-semibold ${isLight ? 'text-stone-600' : 'text-white/60'}`}>Quadrant Clear</p>
                  <p className={`text-[11px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>No pending missions in this sector</p>
                </div>
              ) : (
                quad.tasks.map((task) => {
                  const deadline = formatDeadlineRelative(task.dueDate, task.completed);
                  return (
                    <motion.div
                      layout
                      key={task.id}
                      className={`p-4 rounded-lg border transition-all liquid-glass-subtle ${
                        isLight ? 'border-black/[0.06]' : 'border-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <button
                            onClick={() => onToggleComplete(task)}
                            className={`mt-0.5 w-6 h-6 rounded-full border flex items-center justify-center text-xs transition-colors shrink-0 cursor-pointer ${
                              isLight ? 'border-black/15 hover:border-[#c6a667]' : 'border-white/15 hover:border-[#c6a667]'
                            }`}
                          >
                            {task.completed && <Check className="w-3.5 h-3.5 text-[#c6a667] stroke-[3]" />}
                          </button>
                          <div className="flex-1 min-w-0" onClick={() => onEditTask(task)}>
                            <h4 className={`text-xs sm:text-sm font-medium truncate cursor-pointer transition-colors ${
                              isLight ? 'text-stone-900 hover:text-[#7a6233]' : 'text-white hover:text-[#c6a667]'
                            }`}>
                              {task.title}
                            </h4>
                            <div className={`flex flex-wrap items-center gap-2 mt-1.5 text-[10px] font-mono uppercase tracking-wider ${
                              isLight ? 'text-stone-400' : 'text-white/40'
                            }`}>
                              {task.dueDate && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {deadline.text}
                                </span>
                              )}
                              {task.subtasks.length > 0 && (
                                <span>
                                  {task.subtasks.filter(s => s.completed).length}/{task.subtasks.length} subtasks
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Move Quick Actions */}
                        <div className="flex items-center gap-1">
                          <button
                            title="Promote / Shift quadrant"
                            onClick={() => {
                              haptic.lightTap();
                              if (quad.id === 'q1') onMoveQuadrant(task, false, true, 'high');
                              else if (quad.id === 'q2') onMoveQuadrant(task, true, false, 'medium');
                              else if (quad.id === 'q3') onMoveQuadrant(task, false, false, 'low');
                              else onMoveQuadrant(task, true, true, 'urgent');
                            }}
                            className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                              isLight ? 'text-stone-400 hover:text-stone-800 hover:bg-stone-100' : 'text-white/30 hover:text-white hover:bg-white/10'
                            }`}
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </div>

          </div>
        ))}
      </div>
    </div>
  );
};
