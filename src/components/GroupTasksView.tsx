import React, { useState, useEffect, useMemo } from 'react';
import { Group, GroupTask, AuthUser, Priority } from '../types';
import { subscribeToGroupTasks, addGroupTask, updateGroupTask, deleteGroupTask, addGroupTaskComment } from '../firebase';
import { ArrowLeft, Plus, Check, Clock, MessageCircle, Send, Trash2, Crown, ChevronDown, ChevronUp, X, AlertCircle, Pencil, Home } from 'lucide-react';
import { haptic } from '../utils/haptics';
import { formatDeadlineRelative, isOverdue } from '../utils/dateHelpers';
import { t } from '../i18n';
import { useHouse } from '../house/store';
import { fmtDate, today } from '../house/dates';
import { houseGroupMatchesHouse, isHouseGroup } from '../groups/houseGroup';

interface GroupTasksViewProps {
  theme: 'dark' | 'light';
  group: Group;
  currentUser: AuthUser;
  onBack: () => void;
  /** Kuća (type: 'house') → prebaci na tab Kuća */
  onOpenHouse?: () => void;
}

export const GroupTasksView: React.FC<GroupTasksViewProps> = ({
  theme,
  group,
  currentUser,
  onBack,
  onOpenHouse,
}) => {
  const isLight = theme === 'light';
  const isHouse = isHouseGroup(group);
  const {
    houseId: activeHouseId,
    assignmentsFor,
    completeShift,
    uncompleteShift,
    memberById,
  } = useHouse();
  const showRotation = isHouse && houseGroupMatchesHouse(group, activeHouseId);
  const rotation = useMemo(
    () => (showRotation ? assignmentsFor(today()) : []),
    [showRotation, assignmentsFor],
  );
  const [tasks, setTasks] = useState<GroupTask[]>([]);
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<Priority>('medium');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [assignedTo, setAssignedTo] = useState<string | undefined>(undefined);
  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [editingTask, setEditingTask] = useState<GroupTask | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<Priority>('medium');
  const [editDue, setEditDue] = useState('');

  useEffect(() => {
    const unsub = subscribeToGroupTasks(group.id, setTasks);
    return () => { if (typeof unsub === 'function') unsub(); };
  }, [group.id]);

  const filteredTasks = useMemo(() => {
    let filtered = tasks;
    if (filter === 'pending') filtered = tasks.filter((t) => !t.completed);
    if (filter === 'completed') filtered = tasks.filter((t) => t.completed);
    return filtered.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const priorityOrder = { urgent: 0, high: 1, medium: 2, low: 3 };
      return (priorityOrder[a.priority] ?? 2) - (priorityOrder[b.priority] ?? 2);
    });
  }, [tasks, filter]);

  const handleAddTask = async () => {
    if (!newTaskTitle.trim()) return;
    haptic.mediumClick();
    const now = new Date().toISOString();
    try {
      const taskId = await addGroupTask(group.id, {
        title: newTaskTitle.trim(),
        description: '',
        priority: newTaskPriority,
        categoryId: '',
        completed: false,
        createdAt: now,
        dueDate: newTaskDue || new Date(Date.now() + 86400000).toISOString(),
        estimatedMinutes: 30,
        recurring: { type: 'none' },
        subtasks: [],
        tags: [],
        order: 0,
        groupId: group.id,
        createdBy: currentUser.uid,
        createdByName: currentUser.displayName || 'User',
        assignedTo: assignedTo,
        assignedToName: group.members.find(m => m.uid === assignedTo)?.displayName,
      }, currentUser);
      console.log('[GroupTasks] Task created OK:', taskId);
      setNewTaskTitle('');
      setNewTaskDue('');
      setAssignedTo(undefined);
      setShowAddTask(false);
    } catch (err) {
      console.error('[GroupTasks] Failed to create task:', err);
      alert('Failed to create task: ' + (err?.message || err));
    }
  };

  const handleToggleComplete = async (task: GroupTask) => {
    haptic.lightTap();
    await updateGroupTask(group.id, task.id, {
      completed: !task.completed,
      completedAt: !task.completed ? new Date().toISOString() : undefined,
    });
  };

  const handleDelete = async (taskId: string) => {
    haptic.deleteAction();
    await deleteGroupTask(group.id, taskId);
  };

  const handleEditStart = (task: GroupTask) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditPriority(task.priority);
    setEditDue(task.dueDate ? task.dueDate.substring(0, 16) : '');
  };

  const handleEditSave = async () => {
    if (!editingTask || !editTitle.trim()) return;
    haptic.mediumClick();
    await updateGroupTask(group.id, editingTask.id, {
      title: editTitle.trim(),
      priority: editPriority,
      dueDate: editDue || editingTask.dueDate,
    });
    setEditingTask(null);
  };

  const handleComment = async (taskId: string) => {
    if (!commentText.trim()) return;
    haptic.lightTap();
    await addGroupTaskComment(group.id, taskId, {
      uid: currentUser.uid,
      displayName: currentUser.displayName || 'User',
      text: commentText.trim(),
    });
    setCommentText('');
  };

  const priorityStyles: Record<Priority, string> = {
    urgent: '#ef4444',
    high: '#c6a667',
    medium: '#3b82f6',
    low: '#22c55e',
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => { haptic.lightTap(); onBack(); }}
          className={`p-2 rounded-xl ${isLight ? 'bg-stone-100 text-stone-600' : 'bg-white/10 text-white/60'}`}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold text-white shrink-0"
          style={{ background: group.color || '#c6a667' }}
        >
          {group.name[0]?.toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className={`text-lg font-bold truncate ${isLight ? 'text-stone-900' : 'text-white'}`}>
              {group.name}
            </h1>
            {isHouse && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#7f9c78]/15 text-[#7f9c78] text-[9px] font-bold uppercase tracking-wider shrink-0">
                <Home className="w-2.5 h-2.5" /> Kuća
              </span>
            )}
          </div>
          <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
            {group.members.length} member{group.members.length !== 1 ? 's' : ''}
          </p>
        </div>
        {isHouse && onOpenHouse && (
          <button
            onClick={() => { haptic.lightTap(); onOpenHouse(); }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#7f9c78]/15 text-[#7f9c78] text-xs font-bold cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" /> Kuća
          </button>
        )}
        <button
          onClick={() => { haptic.lightTap(); setShowAddTask(!showAddTask); }}
          className={`p-2 rounded-xl ${showAddTask ? 'bg-[#c6a667] text-[#14120e]' : isLight ? 'bg-stone-100 text-stone-600' : 'bg-white/10 text-white/60'}`}
        >
          {showAddTask ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
        </button>
      </div>

      {/* House rotation — kuća kao grupa: rotacija iz Kuće + GroupTask zadaci */}
      {showRotation && (
        <div className={`rounded-2xl p-4 border liquid-glass-card ${isLight ? 'border-stone-200' : 'border-white/10'}`}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-stone-600' : 'text-white/70'}`}>
                Rotacija — danas
              </p>
              <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/40'}`}>{fmtDate(today())}</p>
            </div>
            {onOpenHouse && (
              <button
                onClick={() => { haptic.lightTap(); onOpenHouse(); }}
                className="text-[10px] font-semibold text-[#7f9c78] cursor-pointer"
              >
                Sva rotacija →
              </button>
            )}
          </div>
          {rotation.length === 0 ? (
            <p className={`text-xs ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
              Nema kućnih zadataka za danas.
            </p>
          ) : (
            <div className="space-y-2">
              {rotation.map((a) => {
                const assignee = a.assigneeId ? memberById(a.assigneeId) : undefined;
                const done = a.status === 'done';
                const skipped = a.status === 'skipped';
                return (
                  <div
                    key={`${a.task.id}|${a.key}`}
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl ${isLight ? 'bg-stone-50' : 'bg-white/5'}`}
                  >
                    <button
                      onClick={() => {
                        if (skipped) return;
                        haptic.lightTap();
                        if (done) uncompleteShift(a.task.id, a.key);
                        else completeShift(a.task.id, a.key);
                      }}
                      disabled={skipped}
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                        done
                          ? 'bg-[#7f9c78] border-[#7f9c78] cursor-pointer'
                          : skipped
                            ? isLight ? 'border-stone-200 opacity-40' : 'border-white/10 opacity-40'
                            : isLight ? 'border-stone-300 cursor-pointer' : 'border-white/30 cursor-pointer'
                      }`}
                    >
                      {done && <Check className="w-3 h-3 text-white" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-semibold truncate ${
                        done
                          ? isLight ? 'text-stone-400 line-through' : 'text-white/30 line-through'
                          : isLight ? 'text-stone-800' : 'text-white/90'
                      }`}>
                        {a.task.name}
                      </p>
                      <p className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
                        {a.task.time ? `${a.task.time} · ` : ''}
                        {assignee
                          ? `${assignee.emoji} ${assignee.name}`
                          : skipped
                            ? 'preskočeno (pasus)'
                            : 'nema kome'}
                      </p>
                    </div>
                    {done && <span className="text-[10px] font-semibold text-[#7f9c78]">urađeno</span>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className={`flex gap-1 p-1 rounded-2xl border ${isLight ? 'bg-stone-50 border-stone-200' : 'bg-white/5 border-white/10'}`}>
        {(['all', 'pending', 'completed'] as const).map((f) => (
          <button
            key={f}
            onClick={() => { haptic.lightTap(); setFilter(f); }}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer capitalize ${
              filter === f
                ? isLight ? 'bg-white text-stone-900 border border-stone-200 shadow-sm' : 'bg-white/10 text-white border border-white/10'
                : isLight ? 'text-stone-500' : 'text-white/40'
            }`}
          >
            {f === 'all' ? t('groups.all') : f === 'pending' ? t('groups.pending') : t('groups.completed')}
          </button>
        ))}
      </div>

      {/* Add Task Form */}
      {showAddTask && (
        <div className={`rounded-2xl p-4 border liquid-glass-card ${isLight ? 'border-stone-200' : 'border-white/10'}`}>
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder={t('groups.taskTitle')}
            className={`w-full px-4 py-3 rounded-xl border text-sm mb-3 ${
              isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
            }`}
            autoFocus
          />
          <div className="flex gap-2 mb-3">
            {(['urgent', 'high', 'medium', 'low'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setNewTaskPriority(p)}
                className={`flex-1 py-2 rounded-xl text-[10px] font-bold uppercase transition-all cursor-pointer border ${
                  newTaskPriority === p ? 'text-white' : isLight ? 'text-stone-500 border-stone-200' : 'text-white/40 border-white/10'
                }`}
                style={newTaskPriority === p ? { background: priorityStyles[p], borderColor: priorityStyles[p] } : {}}
              >
                {p}
              </button>
            ))}
          </div>
          <input
            type="datetime-local"
            value={newTaskDue}
            onChange={(e) => setNewTaskDue(e.target.value)}
            className={`w-full px-4 py-2.5 rounded-xl border text-xs mb-3 ${
              isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
            }`}
          />
          <div className="mb-3">
            <p className={`text-xs font-semibold mb-1 ${isLight ? 'text-stone-600' : 'text-white/60'}`}>{t('groups.assignTo')}</p>
            <select
              value={assignedTo || ''}
              onChange={(e) => setAssignedTo(e.target.value || undefined)}
              className={`w-full px-4 py-2.5 rounded-xl border text-xs ${
                isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
              }`}
            >
              <option value="">Unassigned</option>
              {group.members.map(m => (
                <option key={m.uid} value={m.uid}>{m.displayName}</option>
              ))}
            </select>
          </div>
          <button
            onClick={handleAddTask}
            disabled={!newTaskTitle.trim()}
            className="w-full py-2.5 rounded-xl bg-[#c6a667] hover:bg-[#d0b078] text-[#14120e] text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            {t('groups.addTask')}
          </button>
        </div>
      )}

      {/* Edit Task Form */}
      {editingTask && (
        <div className={`rounded-2xl p-4 border liquid-glass-card ${isLight ? 'border-stone-200' : 'border-white/10'}`}>
          <p className={`text-xs font-semibold mb-3 ${isLight ? 'text-stone-600' : 'text-white/60'}`}>{t('groups.editTask')}</p>
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            placeholder={t('groups.taskTitle')}
            className={`w-full px-4 py-3 rounded-xl border text-sm mb-3 ${
              isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
            }`}
            autoFocus
          />
          <div className="flex gap-2 mb-3">
            {(['urgent', 'high', 'medium', 'low'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setEditPriority(p)}
                className={`flex-1 py-2 rounded-xl text-[10px] font-bold uppercase transition-all cursor-pointer border ${
                  editPriority === p ? 'text-white' : isLight ? 'text-stone-500 border-stone-200' : 'text-white/40 border-white/10'
                }`}
                style={editPriority === p ? { background: priorityStyles[p], borderColor: priorityStyles[p] } : {}}
              >
                {p}
              </button>
            ))}
          </div>
          <input
            type="datetime-local"
            value={editDue}
            onChange={(e) => setEditDue(e.target.value)}
            className={`w-full px-4 py-2.5 rounded-xl border text-xs mb-3 ${
              isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
            }`}
          />
          <div className="flex gap-2">
            <button
              onClick={() => setEditingTask(null)}
              className={`flex-1 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                isLight ? 'border-stone-200 text-stone-600' : 'border-white/10 text-white/60'
              }`}
            >
              {t('groups.cancel')}
            </button>
            <button
              onClick={handleEditSave}
              disabled={!editTitle.trim()}
              className="flex-1 py-2.5 rounded-xl bg-[#c6a667] hover:bg-[#d0b078] text-[#14120e] text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              {t('groups.saveChanges')}
            </button>
          </div>
        </div>
      )}

      {/* Tasks List */}
      {filteredTasks.length === 0 ? (
        <div className={`text-center py-12 rounded-2xl border ${isLight ? 'bg-white border-stone-200' : 'bg-white/5 border-white/10'}`}>
          <p className={`text-sm ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
            {filter === 'all' ? t('groups.noTasksYet') : filter === 'pending' ? t('groups.noPendingTasks') : t('groups.noCompletedTasks')}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredTasks.map((task) => {
            const deadline = formatDeadlineRelative(task.dueDate, task.completed);
            const overdue = isOverdue(task.dueDate, task.completed);
            const isExpanded = expandedTask === task.id;
            const creator = group.members.find((m) => m.uid === task.createdBy);
            return (
              <div
                key={task.id}
                className={`rounded-2xl border-2 overflow-hidden transition-all ${
                  isLight ? 'bg-white' : 'bg-[#121110]/90'
                }`}
                style={{ borderColor: task.completed ? (isLight ? '#e2e8f0' : 'rgba(255,255,255,0.1)') : priorityStyles[task.priority] + '60', borderRadius: '1.5rem' }}
              >
                <div className="flex items-center gap-3 px-4 py-3">
                  <button
                    onClick={() => handleToggleComplete(task)}
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                      task.completed
                        ? 'bg-[#7f9c78] border-[#7f9c78]'
                        : isLight ? 'border-stone-300' : 'border-white/30'
                    }`}
                  >
                    {task.completed && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold truncate ${
                      task.completed
                        ? isLight ? 'text-stone-400 line-through' : 'text-white/30 line-through'
                        : isLight ? 'text-stone-800' : 'text-white/90'
                    }`}>
                      {task.title}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      {creator && (
                        <span className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
                          by {creator.displayName}
                        </span>
                      )}
                      {task.assignedToName && (
                        <span className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-white/40'}`}>
                          â†’ {task.assignedToName}
                        </span>
                      )}
                      {overdue && !task.completed && <AlertCircle className="w-3 h-3 text-[#c24b3e]" />}
                      <span className={`text-[10px] ${overdue && !task.completed ? 'text-[#c24b3e]' : isLight ? 'text-stone-400' : 'text-white/40'}`}>
                        {deadline.text}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => { haptic.lightTap(); setExpandedTask(isExpanded ? null : task.id); }}
                    className={`p-1.5 rounded-lg ${isLight ? 'text-stone-400 hover:bg-stone-100' : 'text-white/40 hover:bg-white/5'}`}
                  >
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>

                {/* Expanded: Comments */}
                {isExpanded && (
                  <div className={`px-4 pb-4 border-t ${isLight ? 'border-stone-100' : 'border-white/5'}`}>
                    <div className="mt-3 space-y-2">
                      {task.comments?.map((c) => (
                        <div key={c.id} className={`px-3 py-2 rounded-xl text-xs ${isLight ? 'bg-stone-50' : 'bg-white/5'}`}>
                          <span className={`font-semibold ${isLight ? 'text-stone-700' : 'text-white/70'}`}>{c.displayName}</span>
                          <span className={`ml-2 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>{c.text}</span>
                        </div>
                      ))}
                      {(!task.comments || task.comments.length === 0) && (
                        <p className={`text-[10px] text-center py-2 ${isLight ? 'text-stone-300' : 'text-white/20'}`}>
                          {t('groups.noCommentsYet')}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2 mt-3">
                      <input
                        type="text"
                        value={expandedTask === task.id ? commentText : ''}
                        onChange={(e) => setCommentText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleComment(task.id)}
                        placeholder={t('groups.addComment')}
                        className={`flex-1 px-3 py-2 rounded-xl border text-xs ${
                          isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
                        }`}
                      />
                      <button
                        onClick={() => handleComment(task.id)}
                        disabled={!commentText.trim()}
                        className="p-2 rounded-xl bg-[#c6a667] text-[#14120e] disabled:opacity-40 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {task.createdBy === currentUser.uid && (
                      <>
                        <div className="flex gap-2 mt-2">
                          <button
                            onClick={() => handleEditStart(task)}
                            className="flex items-center gap-1 text-[10px] text-[#c6a667] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" /> {t('groups.editTask')}
                          </button>
                          <button
                            onClick={() => handleDelete(task.id)}
                            className="flex items-center gap-1 text-[10px] text-[#c24b3e] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> {t('groups.deleteTask')}
                          </button>
                        </div>
                        <div className="mt-2">
                          <select
                            value={task.assignedTo || ''}
                            onChange={async (e) => {
                              const uid = e.target.value || undefined;
                              await updateGroupTask(group.id, task.id, {
                                assignedTo: uid,
                                assignedToName: group.members.find(m => m.uid === uid)?.displayName,
                              });
                            }}
                            className={`w-full px-3 py-1.5 rounded-xl border text-[10px] ${
                              isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/5 border-white/10 text-white'
                            }`}
                          >
                            <option value="">{t('groups.unassigned')}</option>
                            {group.members.map(m => (
                              <option key={m.uid} value={m.uid}>{m.displayName}</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
