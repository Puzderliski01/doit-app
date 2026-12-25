/**
 * DoIT — Features/Notifications (reminder engine)
 *
 * Background Deadline & Reminder Checker: svakih 25s proverava taskove kojima
 * dueDate ulazi u `reminderMinutesBefore` prozor (ili je do 1h prošao) i loguje
 * email reminder jednom (`reminderSent` markica na tasku).
 */
import { useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Task } from '../../types';

export interface UseReminderEngineOptions {
  tasks: Task[];
  setTasks: Dispatch<SetStateAction<Task[]>>;
  userEmail: string;
  /** Loguje email reminder za task (bez sporedne push notifikacije). */
  logReminderEmail: (task: Task) => void;
}

export function useReminderEngine({ tasks, setTasks, userEmail, logReminderEmail }: UseReminderEngineOptions) {
  useEffect(() => {
    const checkReminders = () => {
      const now = Date.now();
      tasks.forEach((task) => {
        if (!task.completed && task.dueDate && !task.reminderSent) {
          const dueTime = new Date(task.dueDate).getTime();
          const minutesBefore = task.reminderMinutesBefore || 30;
          const triggerWindowMs = minutesBefore * 60 * 1000;
          const diff = dueTime - now;

          // If due within the trigger window or slightly past
          if (diff <= triggerWindowMs && diff > -1000 * 60 * 60) {
            logReminderEmail(task);
            // Mark reminderSent on task
            setTasks(prev => prev.map(t => t.id === task.id ? { ...t, reminderSent: true } : t));
          }
        }
      });
    };

    checkReminders();
    const interval = setInterval(checkReminders, 25000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, userEmail]);
}
