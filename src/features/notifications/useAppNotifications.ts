/**
 * DoIT — Features/Notifications
 *
 * Toasti + notification center + email logovi: stanje, Firestore sync,
 * sistemski push i online/offline detekcija. View samo renderuje.
 * (LifeOS obrazac: service/hook sloj bez view-a.)
 */
import { useEffect, useState } from 'react';
import type { AuthUser, AppNotification, NotificationLog, Task, ViewMode } from '../../types';
import type { User } from 'firebase/auth';
import { notificationEngine } from '../../utils/notificationEngine';
import { initPushNotifications, showLocalNotification, isPushSupported } from '../../utils/pushNotifications';
import { requestPushToFirestore } from '../../utils/backgroundNotifier';
import {
  saveUserNotificationToFirestore,
  markAllNotificationsReadInFirestore,
  clearAllNotificationsInFirestore,
  deleteSingleNotificationFromFirestore,
} from '../../firebase';

export interface UseAppNotificationsOptions {
  currentUser: AuthUser | User | null;
  tasks: Task[];
  /** Email za reminder polling (prosleđuje se u logEmailReminder). */
  userEmail?: string;
  /** Akcija tosta: otvaranje view-a (open_matrix / open_calendar). */
  onNavigate: (view: ViewMode) => void;
  /** Akcija tosta: otvaranje task modal-a za zadati task. */
  onOpenTask: (task: Task) => void;
}

export function useAppNotifications({ currentUser, tasks, userEmail, onNavigate, onOpenTask }: UseAppNotificationsOptions) {
  const [notificationLogs, setNotificationLogs] = useState<NotificationLog[]>(() => notificationEngine.getLogs());
  const [appNotifications, setAppNotifications] = useState<AppNotification[]>(() => notificationEngine.getAppNotifications());
  const [activeToasts, setActiveToasts] = useState<AppNotification[]>([]);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  /** Puni notifikacije iz Firestore-a (koristi loadNonCritical u App-u). */
  const hydrateAppNotifications = (notifs: AppNotification[]) => setAppNotifications(notifs);

  const triggerAppNotification = (notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => {
    const created = notificationEngine.pushAppNotification(notif);
    setAppNotifications(prev => [created, ...prev.filter(n => n.id !== created.id)].slice(0, 50));
    setActiveToasts(prev => [created, ...prev.filter(t => t.id !== created.id)].slice(0, 3));

    // Auto-dismiss live toast after 4.5 seconds
    setTimeout(() => {
      setActiveToasts(prev => prev.filter(t => t.id !== created.id));
    }, 4500);

    if (currentUser && !(currentUser as AuthUser).isGuest) {
      saveUserNotificationToFirestore(currentUser.uid, created).catch(console.error);

      // Write push request for background notification (native wrapper / screen off)
      const isUrgent = created.type === 'urgent_priority' || created.type === 'overdue' || created.type === 'deadline';
      if (isUrgent) {
        requestPushToFirestore(currentUser.uid, {
          title: created.title,
          body: created.message,
          tag: created.type,
          taskId: created.taskId,
          requireInteraction: created.type === 'urgent_priority' || created.type === 'overdue',
        }).catch(console.error);
      }
    }

    // Send push notification (system notification, works even when app is in background)
    if (isPushSupported() && Notification.permission === 'granted') {
      showLocalNotification({
        title: created.title,
        body: created.message,
        tag: created.type,
        taskId: created.taskId,
        requireInteraction: created.type === 'urgent_priority' || created.type === 'overdue',
      });
    }
  };

  const handleDismissToast = (id: string) => {
    setActiveToasts(prev => prev.filter(t => t.id !== id));
    setAppNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    if (currentUser && !(currentUser as AuthUser).isGuest) {
      markAllNotificationsReadInFirestore(currentUser.uid, [id]).catch(console.error);
    }
  };

  const handleDeleteNotification = (id: string) => {
    notificationEngine.deleteAppNotification(id);
    setAppNotifications(prev => prev.filter(n => n.id !== id));
    setActiveToasts(prev => prev.filter(t => t.id !== id));
    if (currentUser && !(currentUser as AuthUser).isGuest) {
      deleteSingleNotificationFromFirestore(currentUser.uid, id).catch(console.error);
    }
  };

  const handleClearAllAppNotifications = () => {
    const ids = appNotifications.map(n => n.id);
    notificationEngine.saveAppNotifications([]);
    setAppNotifications([]);
    setActiveToasts([]);
    if (currentUser && !(currentUser as AuthUser).isGuest && ids.length > 0) {
      clearAllNotificationsInFirestore(currentUser.uid, ids).catch(console.error);
    }
  };

  const handleMarkAllRead = () => {
    const ids = appNotifications.map(n => n.id);
    notificationEngine.markAllAsRead();
    setAppNotifications(prev => prev.map(n => ({ ...n, read: true })));
    if (currentUser && !(currentUser as AuthUser).isGuest && ids.length > 0) {
      markAllNotificationsReadInFirestore(currentUser.uid, ids).catch(console.error);
    }
  };

  const handleToastAction = (notif: AppNotification) => {
    if (notif.actionType === 'open_matrix') {
      onNavigate('matrix');
    } else if (notif.actionType === 'open_calendar') {
      onNavigate('calendar');
    } else if (notif.actionType === 'open_house') {
      onNavigate('house');
    } else if (notif.taskId) {
      const target = tasks.find(t => t.id === notif.taskId);
      if (target) onOpenTask(target);
    }
  };

  const handleTriggerTestEmail = (task: Task, email: string) => {
    notificationEngine.dispatchEmailReminder(task, email).then(log => {
      setNotificationLogs(prev => [log, ...prev]);
    });
  };

  /**
   * Reminder polling iz App-a: šalje email i samo ažurira logove
   * (bez duplicate notifikacije u notification center).
   */
  const logReminderEmail = (task: Task) => {
    notificationEngine.logEmailReminder(task, userEmail ?? '').then(log => {
      setNotificationLogs(prev => [log, ...prev].slice(0, 50));
    });
  };

  const clearNotificationLogs = () => {
    notificationEngine.saveLogs([]);
    setNotificationLogs([]);
  };

  /** Lokalni reset bez diranja Firestore (logout / clear data). */
  const clearNotifications = () => {
    setAppNotifications([]);
    setActiveToasts([]);
  };

  // Request browser notification permission and initialize push on mount
  useEffect(() => {
    notificationEngine.requestPermission();
    initPushNotifications();
  }, []);

  // Online / Offline Detection
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      triggerAppNotification({
        type: 'sync',
        title: '🌐 Online Connection Restored',
        message: 'Back online. Queued changes will sync automatically.',
      });
    };
    const handleOffline = () => {
      setIsOnline(false);
      triggerAppNotification({
        type: 'sync',
        title: '⚡ Offline Mode Active',
        message: 'All changes are cached securely in local storage and will sync automatically.',
      });
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return {
    notificationLogs,
    appNotifications,
    activeToasts,
    isOnline,
    hydrateAppNotifications,
    triggerAppNotification,
    handleDismissToast,
    handleDeleteNotification,
    handleClearAllAppNotifications,
    handleMarkAllRead,
    handleToastAction,
    handleTriggerTestEmail,
    logReminderEmail,
    clearNotificationLogs,
    clearNotifications,
  };
}
