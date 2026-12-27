/**
 * DoIT — Features/Tasks
 *
 * Task CRUD + Firestore sync (pending writes/delete tracking), bulk operacije,
 * podzadaci, prioriteti, timeri, Kanban kolone i šabloni. View samo renderuje.
 * (LifeOS obrazac: service/hook sloj bez view-a.)
 */
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type {
  AppNotification,
  AuthUser,
  Category,
  Priority,
  RecurringType,
  Task,
} from '../../types';
import type { User } from 'firebase/auth';
import { saveUserTaskToFirestore, deleteUserTaskFromFirestore } from '../../firebase';
import { haptic } from '../../utils/haptics';
import { calculateNextDueDate, getRecurringLabel } from '../../utils/recurring';

type NotificationInput = Omit<AppNotification, 'id' | 'timestamp' | 'read'>;

export interface UseTasksOptions {
  currentUser: AuthUser | User | null;
  /** Samo pravi Firebase korisnik (ne gost / lokalni). */
  canSyncToFirestore: boolean;
  tasks: Task[];
  setTasks: Dispatch<SetStateAction<Task[]>>;
  categories: Category[];
  userEmail: string;
  /** Task koji je trenutno u TaskFormModal-u (edit vs. create). */
  editingTask: Task | null;
  setEditingTask: (task: Task | null) => void;
  setIsTaskModalOpen: (open: boolean) => void;
  setRecurringBanner: (message: string | null) => void;
  /** Trenutno filtrirana lista (za „Select All" u bulk modu). */
  filteredTasks: Task[];
  pendingWritesRef: MutableRefObject<Map<string, Task>>;
  pendingDeletesRef: MutableRefObject<Set<string>>;
  triggerAppNotification: (notif: NotificationInput) => void;
  bulkMode: boolean;
  setBulkMode: Dispatch<SetStateAction<boolean>>;
  selectedTasks: Set<string>;
  setSelectedTasks: Dispatch<SetStateAction<Set<string>>>;
  /** Kućne virtualne smene: toggle ide u House store, ne u task CRUD/Firestore. */
  onToggleHouseTask?: (task: Task) => void;
}

export function useTasks({
  currentUser,
  canSyncToFirestore,
  tasks,
  setTasks,
  categories,
  userEmail,
  editingTask,
  setEditingTask,
  setIsTaskModalOpen,
  setRecurringBanner,
  filteredTasks,
  pendingWritesRef,
  pendingDeletesRef,
  triggerAppNotification,
  bulkMode,
  setBulkMode,
  selectedTasks,
  setSelectedTasks,
  onToggleHouseTask,
}: UseTasksOptions) {
  const handleToggleComplete = (task: Task) => {
    if (task.houseTaskId) {
      onToggleHouseTask?.(task);
      return;
    }

    const isNowCompleted = !task.completed;
    let updatedTask: Task;

    if (isNowCompleted && task.recurring && task.recurring.type !== 'none') {
      // Recurring task completed!
      const nextDue = calculateNextDueDate(task.dueDate, task.recurring);

      // Update original or advance to next iteration
      updatedTask = {
        ...task,
        completed: false, // Reset completion for next cycle
        dueDate: nextDue,
        reminderSent: false,
        createdAt: new Date().toISOString(),
        subtasks: task.subtasks.map(st => ({ ...st, completed: false })) // Reset subtasks for next round
      };

      const bannerMsg = `"${task.title}" marked complete! Next cycle scheduled for ${new Date(nextDue).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} (${getRecurringLabel(task.recurring)}).`;
      setRecurringBanner(bannerMsg);
      setTimeout(() => setRecurringBanner(null), 6000);

      triggerAppNotification({
        type: 'recurring',
        title: '🔁 Recurring Cycle Advanced',
        message: `"${task.title}" rescheduled for next cycle (${getRecurringLabel(task.recurring)}).`
      });

    } else {
      updatedTask = {
        ...task,
        completed: isNowCompleted,
        completedAt: isNowCompleted ? new Date().toISOString() : undefined
      };

      if (isNowCompleted) {
        triggerAppNotification({
          type: 'achievement',
          title: '🎉 Task Completed!',
          message: `Great job! "${task.title}" has been marked complete.`,
          actionLabel: 'Analytics'
        });
      }
    }

    setTasks(prev => prev.map(t => t.id === task.id ? updatedTask : t));
    if (canSyncToFirestore) {
      pendingWritesRef.current.set(updatedTask.id, updatedTask);
      saveUserTaskToFirestore(currentUser!.uid, updatedTask)
        .then(() => { pendingWritesRef.current.delete(updatedTask.id); })
        .catch(console.error);
    }
  };

  const handleSaveTask = (taskData: Partial<Task>) => {
    if (editingTask) {
      // Update existing
      const updated: Task = { ...editingTask, ...taskData } as Task;
      setTasks(prev => prev.map(t => t.id === editingTask.id ? updated : t));
      if (canSyncToFirestore) {
        pendingWritesRef.current.set(updated.id, updated);
        saveUserTaskToFirestore(currentUser!.uid, updated)
          .then(() => { pendingWritesRef.current.delete(updated.id); })
          .catch(console.error);
      }
    } else {
      // Create new
      const newTask: Task = {
        id: 'task-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        title: taskData.title || 'Untitled Task',
        description: taskData.description || '',
        priority: taskData.priority || 'high',
        categoryId: taskData.categoryId || categories[0]?.id || 'cat-work',
        completed: false,
        createdAt: new Date().toISOString(),
        dueDate: taskData.dueDate || new Date().toISOString(),
        estimatedMinutes: taskData.estimatedMinutes || 30,
        recurring: taskData.recurring || { type: 'none' },
        subtasks: taskData.subtasks || [],
        tags: taskData.tags || [],
        reminderEmail: taskData.reminderEmail || userEmail,
        reminderMinutesBefore: taskData.reminderMinutesBefore || 30,
        reminderSent: false,
        isImportant: taskData.isImportant ?? true,
        isUrgent: taskData.isUrgent ?? false,
        order: tasks.length + 1
      };
      setTasks(prev => [newTask, ...prev]);

      if (canSyncToFirestore) {
        pendingWritesRef.current.set(newTask.id, newTask);
        saveUserTaskToFirestore(currentUser!.uid, newTask)
          .then(() => { pendingWritesRef.current.delete(newTask.id); })
          .catch(console.error);
      }

      if (newTask.priority === 'urgent') {
        triggerAppNotification({
          type: 'urgent_priority',
          title: '🚨 Urgent Priority Task Added',
          message: `"${newTask.title}" requires immediate focus.`,
          actionLabel: 'View Task',
          actionType: 'view_task',
          taskId: newTask.id
        });
      }
    }
    setEditingTask(null);
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks(prev => prev.filter(t => t.id !== taskId));
    pendingWritesRef.current.delete(taskId);
    if (canSyncToFirestore) {
      pendingDeletesRef.current.add(taskId);
      deleteUserTaskFromFirestore(currentUser!.uid, taskId)
        .then(() => { pendingDeletesRef.current.delete(taskId); })
        .catch(console.error);
    }
  };

  const handleClearCompleted = () => {
    const completedIds = tasks.filter(t => t.completed).map(t => t.id);
    if (completedIds.length === 0) return;
    haptic.deleteAction();
    setTasks(prev => prev.filter(t => !t.completed));
    completedIds.forEach(id => pendingWritesRef.current.delete(id));
    if (canSyncToFirestore) {
      completedIds.forEach(id => {
        pendingDeletesRef.current.add(id);
        deleteUserTaskFromFirestore(currentUser!.uid, id)
          .then(() => { pendingDeletesRef.current.delete(id); })
          .catch(console.error);
      });
    }
  };

  // Bulk operations
  const handleToggleBulkMode = () => {
    setBulkMode(!bulkMode);
    setSelectedTasks(new Set());
  };

  const handleSelectTask = (taskId: string) => {
    setSelectedTasks(prev => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const selectableFiltered = filteredTasks.filter(t => !t.houseTaskId);

  const handleSelectAll = () => {
    if (selectedTasks.size === selectableFiltered.length) {
      setSelectedTasks(new Set());
    } else {
      setSelectedTasks(new Set(selectableFiltered.map(t => t.id)));
    }
  };

  const handleBulkComplete = () => {
    selectedTasks.forEach(id => {
      const task = filteredTasks.find(t => t.id === id) ?? tasks.find(t => t.id === id);
      if (task && !task.completed) handleToggleComplete(task);
    });
    setSelectedTasks(new Set());
    setBulkMode(false);
  };

  const handleBulkDelete = () => {
    selectedTasks.forEach(id => {
      // Virtualne kućne smene ne brišu se iz tasks — samo preskoči.
      if (filteredTasks.some(t => t.id === id && t.houseTaskId)) return;
      handleDeleteTask(id);
    });
    setSelectedTasks(new Set());
    setBulkMode(false);
  };

  const handleBulkChangePriority = (priority: Priority) => {
    selectedTasks.forEach(id => handleChangePriority(id, priority));
    setSelectedTasks(new Set());
    setBulkMode(false);
  };

  const handleToggleImportant = (taskId: string) => {
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, isImportant: !t.isImportant } : t));
  };

  const handleDuplicateTask = (task: Task) => {
    const duplicated: Task = {
      ...task,
      id: 'task-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      title: `${task.title} (Copy)`,
      completed: false,
      completedAt: undefined,
      createdAt: new Date().toISOString(),
      reminderSent: false,
      subtasks: task.subtasks.map(s => ({ ...s, id: 'sub-' + Math.random().toString(36).substring(2, 6), completed: false }))
    };
    setTasks(prev => [duplicated, ...prev]);
    if (canSyncToFirestore) {
      pendingWritesRef.current.set(duplicated.id, duplicated);
      saveUserTaskToFirestore(currentUser!.uid, duplicated)
        .then(() => { pendingWritesRef.current.delete(duplicated.id); })
        .catch(console.error);
    }
  };

  const handleChangePriority = (taskId: string, priority: Priority) => {
    let updatedTask: Task | null = null;
    setTasks(prev => prev.map(t => {
      if (t.id === taskId) {
        updatedTask = {
          ...t,
          priority,
          isUrgent: priority === 'urgent',
          isImportant: priority === 'urgent' || priority === 'high'
        };
        return updatedTask;
      }
      return t;
    }));
    if (canSyncToFirestore && updatedTask) {
      pendingWritesRef.current.set(updatedTask.id, updatedTask);
      saveUserTaskToFirestore(currentUser!.uid, updatedTask)
        .then(() => { pendingWritesRef.current.delete(updatedTask.id); })
        .catch(console.error);
    }
  };

  const handleToggleSubtask = (taskId: string, subtaskId: string) => {
    let updatedTask: Task | null = null;
    setTasks(prev => prev.map(t => {
      if (t.id === taskId) {
        let isNowAllComplete = false;
        const updatedSubtasks = t.subtasks.map(st => {
          if (st.id === subtaskId) {
            const nextCompleted = !st.completed;
            return { ...st, completed: nextCompleted };
          }
          return st;
        });

        const completedCount = updatedSubtasks.filter(s => s.completed).length;
        if (completedCount === updatedSubtasks.length && updatedSubtasks.length > 0) {
          isNowAllComplete = true;
        }

        if (isNowAllComplete) {
          triggerAppNotification({
            type: 'subtask_complete',
            title: '✨ Subtasks 100% Complete!',
            message: `All subtasks for "${t.title}" are finished! Ready to complete task.`,
            taskId: t.id,
            actionLabel: 'View Task',
            actionType: 'view_task'
          });
        }

        updatedTask = { ...t, subtasks: updatedSubtasks };
        return updatedTask;
      }
      return t;
    }));

    if (canSyncToFirestore && updatedTask) {
      pendingWritesRef.current.set(updatedTask.id, updatedTask);
      saveUserTaskToFirestore(currentUser!.uid, updatedTask)
        .then(() => { pendingWritesRef.current.delete(updatedTask.id); })
        .catch(console.error);
    }
  };

  const handleMoveQuadrant = (task: Task, isUrgent: boolean, isImportant: boolean, priority: Priority) => {
    const updated = { ...task, isUrgent, isImportant, priority };
    setTasks(prev => prev.map(t => {
      if (t.id === task.id) {
        return updated;
      }
      return t;
    }));
    if (canSyncToFirestore) {
      pendingWritesRef.current.set(updated.id, updated);
      saveUserTaskToFirestore(currentUser!.uid, updated)
        .then(() => { pendingWritesRef.current.delete(updated.id); })
        .catch(console.error);
    }
  };

  const handleQuickAdd = (data: {
    title: string;
    priority: Priority;
    categoryId: string;
    dueDate: string;
    recurringType: RecurringType;
  }) => {
    const newTask: Task = {
      id: 'task-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      title: data.title,
      description: '',
      priority: data.priority,
      categoryId: data.categoryId,
      completed: false,
      createdAt: new Date().toISOString(),
      dueDate: data.dueDate,
      estimatedMinutes: 30,
      recurring: { type: data.recurringType },
      subtasks: [],
      tags: [],
      reminderEmail: userEmail,
      reminderMinutesBefore: 30,
      reminderSent: false,
      isImportant: data.priority === 'urgent' || data.priority === 'high',
      isUrgent: data.priority === 'urgent',
      order: 1
    };
    setTasks(prev => [newTask, ...prev]);
    if (canSyncToFirestore) {
      pendingWritesRef.current.set(newTask.id, newTask);
      saveUserTaskToFirestore(currentUser!.uid, newTask)
        .then(() => { pendingWritesRef.current.delete(newTask.id); })
        .catch(console.error);
    }
    if (newTask.priority === 'urgent') {
      triggerAppNotification({
        type: 'urgent_priority',
        title: '🚨 Urgent Priority Task Added',
        message: `"${newTask.title}" requires immediate focus.`,
        actionLabel: 'View Task',
        actionType: 'view_task',
        taskId: newTask.id
      });
    }
  };

  // Kanban: Move task to different column
  const handleMoveTask = (taskId: string, column: string) => {
    let updatedTask: Task | null = null;
    setTasks(prev => prev.map(t => {
      if (t.id === taskId) {
        updatedTask = { ...t, kanbanColumn: column as any, completed: column === 'done' };
        return updatedTask;
      }
      return t;
    }));
    if (canSyncToFirestore && updatedTask) {
      pendingWritesRef.current.set(updatedTask.id, updatedTask);
      saveUserTaskToFirestore(currentUser!.uid, updatedTask)
        .then(() => { pendingWritesRef.current.delete(updatedTask.id); })
        .catch(console.error);
    }
  };

  // Time Tracking: Start timer
  const handleStartTimer = (taskId: string) => {
    let updatedTask: Task | null = null;
    setTasks(prev => prev.map(t => {
      if (t.id === taskId) {
        updatedTask = { ...t, timerStartedAt: new Date().toISOString() };
        return updatedTask;
      }
      return t;
    }));
    if (canSyncToFirestore && updatedTask) {
      pendingWritesRef.current.set(updatedTask.id, updatedTask);
      saveUserTaskToFirestore(currentUser!.uid, updatedTask)
        .then(() => { pendingWritesRef.current.delete(updatedTask.id); })
        .catch(console.error);
    }
  };

  // Time Tracking: Stop timer
  const handleStopTimer = (taskId: string) => {
    let updatedTask: Task | null = null;
    setTasks(prev => prev.map(t => {
      if (t.id === taskId && t.timerStartedAt) {
        const startMs = new Date(t.timerStartedAt).getTime();
        const durationMs = Date.now() - startMs;
        const entry = {
          id: `te-${Date.now()}`,
          start: t.timerStartedAt,
          end: new Date().toISOString(),
          durationMs,
        };
        updatedTask = {
          ...t,
          timerStartedAt: undefined,
          timeEntries: [...(t.timeEntries || []), entry],
          actualMinutes: ((t.actualMinutes || 0) * 60000 + durationMs) / 60000,
        };
        return updatedTask;
      }
      return t;
    }));
    if (canSyncToFirestore && updatedTask) {
      pendingWritesRef.current.set(updatedTask.id, updatedTask);
      saveUserTaskToFirestore(currentUser!.uid, updatedTask)
        .then(() => { pendingWritesRef.current.delete(updatedTask.id); })
        .catch(console.error);
    }
  };

  // Time Tracking: Add manual entry
  const handleAddTimeEntry = (taskId: string, entry: any) => {
    let updatedTask: Task | null = null;
    setTasks(prev => prev.map(t => {
      if (t.id === taskId) {
        updatedTask = {
          ...t,
          timeEntries: [...(t.timeEntries || []), entry],
          actualMinutes: ((t.actualMinutes || 0) * 60000 + entry.durationMs) / 60000,
        };
        return updatedTask;
      }
      return t;
    }));
    if (canSyncToFirestore && updatedTask) {
      pendingWritesRef.current.set(updatedTask.id, updatedTask);
      saveUserTaskToFirestore(currentUser!.uid, updatedTask)
        .then(() => { pendingWritesRef.current.delete(updatedTask.id); })
        .catch(console.error);
    }
  };

  // Time Tracking: Delete entry
  const handleDeleteTimeEntry = (taskId: string, entryId: string) => {
    let updatedTask: Task | null = null;
    setTasks(prev => prev.map(t => {
      if (t.id === taskId) {
        const entries = (t.timeEntries || []).filter(e => e.id !== entryId);
        updatedTask = { ...t, timeEntries: entries };
        return updatedTask;
      }
      return t;
    }));
    if (canSyncToFirestore && updatedTask) {
      pendingWritesRef.current.set(updatedTask.id, updatedTask);
      saveUserTaskToFirestore(currentUser!.uid, updatedTask)
        .then(() => { pendingWritesRef.current.delete(updatedTask.id); })
        .catch(console.error);
    }
  };

  // Templates: Use template to create task
  const handleUseTemplate = (taskData: Partial<Task>) => {
    setEditingTask(null);
    setIsTaskModalOpen(true);
    // Pre-fill the modal - we'll call handleSaveTask directly
    handleSaveTask(taskData);
  };

  return {
    handleToggleComplete,
    handleSaveTask,
    handleDeleteTask,
    handleClearCompleted,
    handleToggleBulkMode,
    handleSelectTask,
    handleSelectAll,
    handleBulkComplete,
    handleBulkDelete,
    handleBulkChangePriority,
    handleToggleImportant,
    handleDuplicateTask,
    handleChangePriority,
    handleToggleSubtask,
    handleMoveQuadrant,
    handleQuickAdd,
    handleMoveTask,
    handleStartTimer,
    handleStopTimer,
    handleAddTimeEntry,
    handleDeleteTimeEntry,
    handleUseTemplate,
  };
}
