import React, { useState, useRef } from 'react';
import { Task, Category, Priority } from '../types';
import {
  Check,
  Clock,
  Repeat,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  Trash2,
  Copy,
  Edit3,
  Mail,
  X,
  CheckCircle2,
  Sparkles,
  ListTodo,
  Star,
  Home,
} from 'lucide-react';
import { motion, AnimatePresence, useMotionValue, useTransform, PanInfo } from 'motion/react';
import confetti from 'canvas-confetti';
import { haptic } from '../utils/haptics';
import { formatDeadlineRelative, isOverdue } from '../utils/dateHelpers';
import { getRecurringLabel } from '../utils/recurring';
import { pickText, t } from '../i18n';

interface TaskCardProps {
  task: Task;
  category?: Category;
  theme: 'dark' | 'light';
  onToggleComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (taskId: string) => void;
  onDuplicate: (task: Task) => void;
  onChangePriority: (taskId: string, priority: Priority) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onTriggerEmailReminder: (task: Task) => void;
  onAIBreakdown?: (task: Task) => void;
  onToggleImportant?: (taskId: string) => void;
  isSelected?: boolean;
  onSelectToggle?: (taskId: string) => void;
  bulkMode?: boolean;
}

const PRIORITY_STYLES: Record<Priority, { dot: string; label: string; lightLabel: string }> = {
  urgent: { dot: 'bg-[#c24b3e]', label: 'text-[#c24b3e]', lightLabel: 'text-[#a83a2e]' },
  high: { dot: 'bg-[#c6a667]', label: 'text-[#c6a667]', lightLabel: 'text-[#7a6233]' },
  medium: { dot: 'bg-[#6e8ca0]', label: 'text-[#6e8ca0]', lightLabel: 'text-[#52707f]' },
  low: { dot: 'bg-[#7f9c78]', label: 'text-[#7f9c78]', lightLabel: 'text-[#5f7c58]' },
};

const PRIORITY_LABEL_KEYS: Record<Priority, 'tasks.urgent' | 'tasks.high' | 'tasks.medium' | 'tasks.low'> = {
  urgent: 'tasks.urgent',
  high: 'tasks.high',
  medium: 'tasks.medium',
  low: 'tasks.low',
};

const PRIORITY_CYCLE: Priority[] = ['low', 'medium', 'high', 'urgent'];

const RECURRING_SHORT: Record<string, { sr: string; en: string }> = {
  daily: { sr: 'Dnevno', en: 'Daily' },
  weekdays: { sr: 'Radni dani', en: 'Weekdays' },
  weekly: { sr: 'Nedeljno', en: 'Weekly' },
  biweekly: { sr: '2 nedelje', en: 'Biweekly' },
  monthly: { sr: 'Mesečno', en: 'Monthly' },
  custom: { sr: 'Po meri', en: 'Custom' },
};

function localizeDeadlineText(text: string, status: string): string {
  if (status === 'completed') return pickText('Završeno', text);
  if (text === 'No deadline') return pickText('Bez roka', text);
  const overdueMatch = text.match(/^Overdue by (.+)$/);
  if (overdueMatch) return pickText(`Prekoračeno ${overdueMatch[1]}`, text);
  const dueInMatch = text.match(/^Due in (.+)$/);
  if (dueInMatch) return pickText(`Za ${dueInMatch[1]}`, text);
  const dueTodayMatch = text.match(/^Due today in (.+)$/);
  if (dueTodayMatch) return pickText(`Danas za ${dueTodayMatch[1]}`, text);
  const tomorrowMatch = text.match(/^Tomorrow at (.+)$/);
  if (tomorrowMatch) return pickText(`Sutra u ${tomorrowMatch[1]}`, text);
  const weekdayAtMatch = text.match(/^(.+) at (.+)$/);
  if (weekdayAtMatch) return pickText(`${weekdayAtMatch[1]} u ${weekdayAtMatch[2]}`, text);
  return text;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  category,
  theme,
  onToggleComplete,
  onEdit,
  onDelete,
  onDuplicate,
  onChangePriority,
  onToggleSubtask,
  onTriggerEmailReminder,
  onAIBreakdown,
  onToggleImportant,
  isSelected = false,
  onSelectToggle,
  bulkMode = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [swipeState, setSwipeState] = useState<'none' | 'complete' | 'delete'>('none');
  const constraintRef = useRef<HTMLDivElement>(null);

  const completedSubtasksCount = task.subtasks.filter(s => s.completed).length;
  const totalSubtasksCount = task.subtasks.length;
  const subtasksProgress = totalSubtasksCount > 0 ? (completedSubtasksCount / totalSubtasksCount) * 100 : 0;

  const deadlineInfo = formatDeadlineRelative(task.dueDate, task.completed);
  const overdue = isOverdue(task.dueDate, task.completed);
  const isLight = theme === 'light';
  const ps = PRIORITY_STYLES[task.priority];
  // Virtualna kućna smena: badge "Kuća", bez editorial akcija (edit/delete/priority/star)
  const isHouse = !!task.houseTaskId;
  const priorityLabel = t(PRIORITY_LABEL_KEYS[task.priority]);
  const recurringShort = RECURRING_SHORT[task.recurring.type];

  // Swipe handling
  const x = useMotionValue(0);
  const completeOpacity = useTransform(x, [0, 80], [0, 1]);
  const deleteOpacity = useTransform(x, [-80, 0], [1, 0]);
  const completeScale = useTransform(x, [0, 80], [0.5, 1]);
  const deleteScale = useTransform(x, [-80, 0], [1, 0.5]);

  const handleDragEnd = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x > 80) {
      haptic.success();
      try {
        const rect = (event.target as HTMLElement).getBoundingClientRect();
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { x: (rect.left + rect.width / 2) / window.innerWidth, y: (rect.top + rect.height / 2) / window.innerHeight },
          colors: ['#c6a667', '#dcc489', '#f5f2ec', '#96793f']
        });
      } catch {}
      onToggleComplete(task);
    } else if (info.offset.x < -80 && !isHouse) {
      haptic.deleteAction();
      onDelete(task.id);
    }
    setSwipeState('none');
  };

  const handleDrag = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x > 40) setSwipeState('complete');
    else if (info.offset.x < -40 && !isHouse) setSwipeState('delete');
    else setSwipeState('none');
  };

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!task.completed) {
      haptic.success();
      try {
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { x: (rect.left + rect.width / 2) / window.innerWidth, y: (rect.top + rect.height / 2) / window.innerHeight },
          colors: ['#c6a667', '#dcc489', '#f5f2ec', '#96793f']
        });
      } catch {}
    } else {
      haptic.lightTap();
    }
    onToggleComplete(task);
  };

  const handleSubtaskToggleInternal = (subId: string) => {
    haptic.lightTap();
    const currentSub = task.subtasks.find(s => s.id === subId);
    const willBeCompleted = !currentSub?.completed;
    const otherCompletedCount = task.subtasks.filter(s => s.id !== subId && s.completed).length;
    const isNowAllDone = willBeCompleted && (otherCompletedCount + 1 === task.subtasks.length);

    if (isNowAllDone) {
      haptic.success();
      try {
        confetti({ particleCount: 25, spread: 45, origin: { y: 0.7 }, colors: ['#c6a667', '#dcc489', '#f5f2ec'] });
      } catch {}
    }
    onToggleSubtask(task.id, subId);
  };

  const handlePriorityCycle = (e: React.MouseEvent) => {
    e.stopPropagation();
    haptic.lightTap();
    const currentIndex = PRIORITY_CYCLE.indexOf(task.priority);
    const nextPriority = PRIORITY_CYCLE[(currentIndex + 1) % PRIORITY_CYCLE.length];
    onChangePriority(task.id, nextPriority);
  };

  const cardSurface = task.completed
    ? isLight
      ? 'bg-[#f6f4ef] border-black/[0.04]'
      : 'bg-white/[0.012] border-white/[0.035]'
    : isLight
      ? 'bg-white border-black/[0.05] hover:border-black/10'
      : 'bg-white/[0.025] border-white/[0.06] hover:border-white/[0.12]';

  return (
    <motion.div
      ref={constraintRef}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, x: -20 }}
      transition={{ duration: 0.2 }}
      className="relative overflow-hidden"
    >
      {/* Swipe Background Indicators */}
      <div className="absolute inset-0 flex items-center justify-between pointer-events-none">
        {!isHouse && (
          <motion.div
            style={{ opacity: deleteOpacity, scale: deleteScale }}
            className="flex items-center gap-2 pl-4"
          >
            <Trash2 className="w-5 h-5 text-[#c24b3e]" />
            <span className="text-xs font-medium text-[#c24b3e]">{pickText('Obriši', 'Delete')}</span>
          </motion.div>
        )}
        <motion.div
          style={{ opacity: completeOpacity, scale: completeScale }}
          className="flex items-center gap-2 pr-4"
        >
          <span className="text-xs font-medium text-[#c6a667]">{pickText('Završi', 'Complete')}</span>
          <CheckCircle2 className="w-5 h-5 text-[#c6a667]" />
        </motion.div>
      </div>

      {/* Swipeable Card */}
      <motion.div
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.4}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        style={{ x }}
        className={`group relative rounded-xl border transition-colors duration-200 touch-pan-y ${cardSurface} ${
          isSelected ? 'border-[#c6a667]/60 bg-[#c6a667]/[0.04]' : ''
        }`}
      >
        <div className="p-4">
          <div className="flex items-start gap-3.5">
            {/* Checkbox / Bulk Select */}
            {bulkMode && onSelectToggle && !isHouse ? (
              <button
                type="button"
                aria-label={pickText('Izaberi zadatak', 'Select task')}
                aria-pressed={isSelected}
                onClick={(e) => { e.stopPropagation(); haptic.lightTap(); onSelectToggle(task.id); }}
                className={`mt-0.5 w-5 h-5 min-h-5 min-w-5 rounded-md flex items-center justify-center transition-all duration-200 cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-[#c6a667] text-[#14120e]'
                    : isLight ? 'border-[1.5px] border-black/15 hover:border-[#c6a667]' : 'border-[1.5px] border-white/20 hover:border-[#c6a667]'
                }`}
              >
                {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
              </button>
            ) : (
              <button
                type="button"
                id={`task-check-${task.id}`}
                aria-label={task.completed
                  ? pickText('Označi kao nezavršeno', 'Mark as incomplete')
                  : pickText('Označi kao završeno', 'Mark as complete')}
                aria-pressed={task.completed}
                onClick={handleCheckboxClick}
                className={`mt-0.5 w-5 h-5 min-h-5 min-w-5 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shrink-0 ${
                  task.completed
                    ? 'bg-[#c6a667] text-[#14120e]'
                    : isLight
                      ? 'border-[1.5px] border-black/15 hover:border-[#c6a667] text-transparent hover:text-[#c6a667]'
                      : 'border-[1.5px] border-white/20 hover:border-[#c6a667] text-transparent hover:text-[#c6a667]'
                }`}
              >
                {task.completed && <Check className="w-3 h-3 stroke-[3]" />}
              </button>
            )}

            {/* Task Info */}
            <div className="flex-1 min-w-0">
              {/* Title + Badges Row */}
              <div className="flex items-start gap-2 mb-1">
                <h3 className={`text-[14px] font-medium leading-snug break-words flex-1 min-w-0 ${
                  task.completed
                    ? isLight ? 'line-through text-stone-400' : 'line-through text-white/40'
                    : isLight ? 'text-stone-900' : 'text-white'
                }`}>
                  {task.title}
                </h3>

                {/* House badge (virtualna smena iz Kuće) */}
                {isHouse && (
                  <span
                    title={pickText('Zadatak iz Kuće — klik na krug završava smenu', 'House task — tap the circle to complete the shift')}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-semibold uppercase tracking-[0.08em] shrink-0 ${
                      isLight ? 'bg-[#7f9c78]/15 text-[#5f7c58]' : 'bg-[#7f9c78]/15 text-[#7f9c78]'
                    }`}
                  >
                    <Home className="w-2.5 h-2.5" />
                    {pickText('Kuća', 'Home')}
                  </span>
                )}

                {/* Importance Star */}
                {onToggleImportant && !isHouse && (
                  <button
                    type="button"
                    aria-label={pickText('Važno', 'Important')}
                    aria-pressed={!!task.isImportant}
                    onClick={(e) => { e.stopPropagation(); haptic.lightTap(); onToggleImportant(task.id); }}
                    className={`min-w-[28px] min-h-[28px] flex items-center justify-center rounded-md transition-all cursor-pointer shrink-0 ${
                      task.isImportant
                        ? 'text-[#c6a667]'
                        : isLight ? 'text-stone-300 hover:text-[#c6a667]' : 'text-white/20 hover:text-[#c6a667]'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" fill={task.isImportant ? 'currentColor' : 'none'} />
                  </button>
                )}

                {/* Action Button */}
                {!isHouse && (
                  <button
                    type="button"
                    aria-label={showMenu ? pickText('Zatvori meni', 'Close menu') : pickText('Više akcija', 'More actions')}
                    aria-expanded={showMenu}
                    onClick={() => { haptic.lightTap(); setShowMenu(!showMenu); }}
                    className={`min-w-[28px] min-h-[28px] flex items-center justify-center rounded-md transition-all cursor-pointer shrink-0 ${
                      showMenu
                        ? 'bg-[#c6a667]/10 text-[#c6a667]'
                        : isLight ? 'text-stone-400 hover:text-stone-600 hover:bg-black/[0.04]' : 'text-white/30 hover:text-white/70 hover:bg-white/[0.06]'
                    }`}
                  >
                    {showMenu ? <X className="w-3.5 h-3.5" /> : <MoreVertical className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              {/* Description */}
              {task.description && (
                <p className={`text-xs line-clamp-1 mb-2 ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
                  {task.description}
                </p>
              )}

              {/* Metadata */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {/* Priority (clickable to cycle; kućne smene fiksne) */}
                {isHouse ? (
                  <span className={`inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.08em] ${isLight ? ps.lightLabel : ps.label}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${ps.dot}`} />
                    {priorityLabel}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handlePriorityCycle}
                    title={pickText('Klikni da promeniš prioritet', 'Click to change priority')}
                    className={`inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.08em] transition-opacity cursor-pointer hover:opacity-75 ${isLight ? ps.lightLabel : ps.label}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${ps.dot}`} />
                    {priorityLabel}
                  </button>
                )}

                {/* Category */}
                {category && (
                  <span className={`inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.08em] ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: category.color }} />
                    {category.name}
                  </span>
                )}

                {/* Deadline */}
                {task.dueDate && (
                  <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                    overdue
                      ? isLight ? 'text-[#a83a2e]' : 'text-[#d96b5e]'
                      : deadlineInfo.status === 'today'
                        ? isLight ? 'text-[#7a6233]' : 'text-[#c6a667]'
                        : isLight ? 'text-stone-500' : 'text-white/45'
                  }`}>
                    <Clock className="w-3 h-3" />
                    {localizeDeadlineText(deadlineInfo.text, deadlineInfo.status)}
                  </span>
                )}

                {/* Recurring */}
                {task.recurring.type !== 'none' && (
                  <span
                    title={pickText(
                      `Ponavlja se: ${recurringShort?.sr ?? task.recurring.type}`,
                      getRecurringLabel(task.recurring) || 'Recurring',
                    )}
                    className={`inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.08em] ${isLight ? 'text-[#7a6233]' : 'text-[#c6a667]/80'}`}
                  >
                    <Repeat className="w-3 h-3" />
                    {recurringShort ? pickText(recurringShort.sr, recurringShort.en) : task.recurring.type}
                  </span>
                )}

                {/* Tags */}
                {task.tags.slice(0, 2).map((tag) => (
                  <span key={tag} className={`inline-flex text-[10px] font-mono ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
                    #{tag}
                  </span>
                ))}
                {task.tags.length > 2 && (
                  <span className={`text-[10px] font-mono ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
                    +{task.tags.length - 2}
                  </span>
                )}
              </div>

              {/* Subtasks Progress */}
              {totalSubtasksCount > 0 && (
                <div className="mt-3">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => { haptic.lightTap(); setIsExpanded(!isExpanded); }}
                    className="w-full text-left cursor-pointer min-h-8"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <ListTodo className={`w-3 h-3 ${isLight ? 'text-stone-500' : 'text-white/40'}`} />
                        <span className={`text-[10px] font-semibold ${isLight ? 'text-stone-500' : 'text-white/45'}`}>
                          {completedSubtasksCount}/{totalSubtasksCount} {pickText('koraka', 'subtasks')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-bold ${isLight ? 'text-stone-600' : 'text-white/50'}`}>
                          {Math.round(subtasksProgress)}%
                        </span>
                        {isExpanded ? (
                          <ChevronUp className={`w-3 h-3 ${isLight ? 'text-stone-500' : 'text-white/40'}`} />
                        ) : (
                          <ChevronDown className={`w-3 h-3 ${isLight ? 'text-stone-500' : 'text-white/40'}`} />
                        )}
                      </div>
                    </div>
                    <div className={`h-1 rounded-full overflow-hidden ${isLight ? 'bg-black/[0.06]' : 'bg-white/[0.08]'}`}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${subtasksProgress}%` }}
                        transition={{ duration: 0.5 }}
                        className="h-full rounded-full bg-[#c6a667]"
                      />
                    </div>
                  </button>

                  {/* Expanded Subtasks */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-2 space-y-1"
                      >
                        {task.subtasks.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => handleSubtaskToggleInternal(sub.id)}
                            aria-pressed={sub.completed}
                            className={`w-full flex items-center gap-2.5 p-2 rounded-lg cursor-pointer transition-colors text-left ${
                              isLight ? 'hover:bg-black/[0.03]' : 'hover:bg-white/[0.04]'
                            }`}
                          >
                            <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border transition-all shrink-0 ${
                              sub.completed
                                ? 'bg-[#c6a667] border-[#c6a667] text-[#14120e]'
                                : isLight ? 'border-black/15 bg-white' : 'border-white/20 bg-transparent'
                            }`}>
                              {sub.completed && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                            <span className={`text-[11px] select-none flex-1 min-w-0 ${
                              sub.completed
                                ? isLight ? 'line-through text-stone-400' : 'line-through text-white/35'
                                : isLight ? 'text-stone-700' : 'text-white/75'
                            }`}>
                              {sub.title}
                            </span>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>

          {/* Inline Action Bar */}
          <AnimatePresence>
            {showMenu && !isHouse && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.15 }}
              >
                <div className={`flex flex-wrap items-center gap-1.5 pt-3 mt-3 border-t ${isLight ? 'border-black/[0.06]' : 'border-white/[0.06]'}`}>
                  <button
                    type="button"
                    onClick={() => { setShowMenu(false); haptic.mediumClick(); onEdit(task); }}
                    className={`flex items-center gap-1.5 min-h-8 px-2.5 py-1.5 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                      isLight
                        ? 'text-stone-600 border border-black/[0.08] hover:bg-black/[0.03]'
                        : 'text-white/60 border border-white/[0.07] hover:bg-white/[0.05]'
                    }`}
                  >
                    <Edit3 className="w-3 h-3" /> {pickText('Uredi', 'Edit')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowMenu(false); onTriggerEmailReminder(task); }}
                    className={`flex items-center gap-1.5 min-h-8 px-2.5 py-1.5 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                      isLight
                        ? 'text-stone-600 border border-black/[0.08] hover:bg-black/[0.03]'
                        : 'text-white/60 border border-white/[0.07] hover:bg-white/[0.05]'
                    }`}
                  >
                    <Mail className="w-3 h-3" /> Email
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowMenu(false); haptic.lightTap(); onDuplicate(task); }}
                    className={`flex items-center gap-1.5 min-h-8 px-2.5 py-1.5 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                      isLight
                        ? 'text-stone-600 border border-black/[0.08] hover:bg-black/[0.03]'
                        : 'text-white/60 border border-white/[0.07] hover:bg-white/[0.05]'
                    }`}
                  >
                    <Copy className="w-3 h-3" /> {pickText('Kopiraj', 'Copy')}
                  </button>

                  {/* Priority Quick-Set */}
                  <div className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border ${
                    isLight ? 'border-black/[0.08]' : 'border-white/[0.07]'
                  }`}>
                    {(['urgent', 'high', 'medium', 'low'] as Priority[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => { setShowMenu(false); haptic.lightTap(); onChangePriority(task.id, p); }}
                        title={t(PRIORITY_LABEL_KEYS[p])}
                        aria-label={t(PRIORITY_LABEL_KEYS[p])}
                        className={`w-2.5 h-2.5 min-h-2.5 min-w-2.5 rounded-full transition-all cursor-pointer ${PRIORITY_STYLES[p].dot} ${
                          task.priority === p ? 'ring-2 ring-offset-1 ring-white/20 scale-110' : 'opacity-40 hover:opacity-80'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => { setShowMenu(false); haptic.deleteAction(); onDelete(task.id); }}
                    className={`flex items-center gap-1.5 min-h-8 px-2.5 py-1.5 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                      isLight
                        ? 'text-[#a83a2e] border border-[#c24b3e]/20 hover:bg-[#c24b3e]/5'
                        : 'text-[#c24b3e] border border-[#c24b3e]/20 hover:bg-[#c24b3e]/10'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" /> {pickText('Obriši', 'Delete')}
                  </button>

                  {onAIBreakdown && (
                    <button
                      type="button"
                      onClick={() => { setShowMenu(false); haptic.mediumClick(); onAIBreakdown(task); }}
                      className={`flex items-center gap-1.5 min-h-8 px-2.5 py-1.5 rounded-lg text-[10px] font-medium transition-all cursor-pointer ${
                        isLight
                          ? 'text-[#7a6233] border border-[#c6a667]/25 hover:bg-[#c6a667]/10'
                          : 'text-[#c6a667] border border-[#c6a667]/25 hover:bg-[#c6a667]/10'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" /> AI
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
};
