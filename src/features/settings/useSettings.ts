/**
 * DoIT — Features/Settings
 *
 * Tema (dark/light + sistemski listener), logout, lokalni backup (export/import),
 * PDF izvoza, calendar sync, clear data i brisanje računa. View samo renderuje.
 * (LifeOS obrazac: service/hook sloj bez view-a.)
 */
import { useState, useEffect } from 'react';
import type { AuthUser, AppNotification, Category, FitnessEntry, Task, UserProfile } from '../../types';
import type { User } from 'firebase/auth';
import { signOut as fbSignOut } from 'firebase/auth';
import {
  auth,
  deleteUserAccount,
  saveUserTaskToFirestore,
  saveUserCategoryToFirestore,
  saveFitnessEntryToFirestore,
  saveUserProfileToFirestore,
  clearLocalAuthSession,
} from '../../firebase';
import { storage } from '../../utils/storage';
import { haptic } from '../../utils/haptics';
import { offlineQueueStorageKey } from '../sync/offlineQueue';
import { exportTasksPDF, exportFitnessPDF } from '../../utils/pdfExport';
import { syncAllTasks } from '../../utils/calendarSync';
import {
  downloadBackupJson,
  exportBackupPayloadAsync,
  restoreBackupPayloadAsync,
  validateBackupPayload,
} from '../../core/backup';
import { clearLocalData, loadFitnessEntries } from '../../core/localData';
import { eventBus } from '../../core/eventBus';

export interface UseSettingsOptions {
  currentUser: AuthUser | User | null;
  /** Zadaci za PDF/calendar (već merge-ovani iz App-a). */
  mergedTasks: Task[];
  categories: Category[];
  fitnessEntries: FitnessEntry[];
  userProfile: UserProfile;
  /** Toast/push iz notifications hook-a. */
  triggerAppNotification: (notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => void;
  /** Reset notification center-a (logout / clear data). */
  clearNotifications: () => void;
  setUser: (user: AuthUser | User | null) => void;
  setTasks: (tasks: Task[]) => void;
  setCategories: (cats: Category[]) => void;
  setFitnessEntries: (entries: FitnessEntry[]) => void;
  /** Zatvaranje auth modal-a pri odjavi. */
  closeAuthModal: () => void;
}

export function useSettings({
  currentUser,
  mergedTasks,
  categories,
  fitnessEntries,
  userProfile,
  triggerAppNotification,
  clearNotifications,
  setUser,
  setTasks,
  setCategories,
  setFitnessEntries,
  closeAuthModal,
}: UseSettingsOptions) {
  // === Tema ===
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const stored = storage.getTheme();
    if (stored === 'dark' || stored === 'light') return stored;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'dark';
  });
  const isLight = theme === 'light';

  // Sistemski theme listener — auto-switch ako korisnik nije ručno postavio prefer
  useEffect(() => {
    const stored = storage.getTheme();
    if (stored) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      setTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Apply theme class to document (ne upisuje se automatski — samo na ručni toggle)
  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.classList.add('light');
      document.body.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
      document.body.classList.remove('light');
    }
  }, [theme]);

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  // === Logout ===
  const handleLogout = async () => {
    try { await fbSignOut(auth); } catch { /* ignore */ }
    clearLocalAuthSession();
    setUser(null);
    setTasks([]);
    clearNotifications();
    closeAuthModal();
  };

  /**
   * Lokalni backup (uzor: LifeOS `core/backup.js`) — uzima SVE `doit*` ključeve
   * (zadaci, kategorije, fitnes, ishrana, Kuća, Study, postavke), ne samo ona
   * koja su u memoriji. Validacija i obnovu radi `core/backup`.
   */
  const handleExportData = async () => {
    try {
      // Async export uključuje i IndexedDB kolekcije (fitnes, ishrana).
      const payload = await exportBackupPayloadAsync('3.0.0');
      const { filename } = downloadBackupJson(payload);
      triggerAppNotification({
        type: 'sync',
        title: 'Backup spreman',
        message: `${Object.keys(payload.entries).length} stavki → ${filename}`,
      });
    } catch (err) {
      triggerAppNotification({
        type: 'sync',
        title: 'Backup nije uspeo',
        message: err instanceof Error ? err.message : 'Nepoznata greška.',
      });
    }
  };

  const handleExportTasksPDF = () => {
    haptic.mediumClick();
    exportTasksPDF(mergedTasks, categories);
  };

  const handleExportFitnessPDF = () => {
    haptic.mediumClick();
    exportFitnessPDF(fitnessEntries, userProfile);
  };

  const [calendarSyncing, setCalendarSyncing] = useState(false);

  const handleSyncToCalendar = async () => {
    if (!currentUser) return;
    setCalendarSyncing(true);
    try {
      const pendingTasks = mergedTasks.filter(t => !t.completed && t.dueDate);
      const result = await syncAllTasks(pendingTasks, categories, new Map());
      alert(`Calendar sync complete!\nSynced: ${result.synced}\nErrors: ${result.errors}`);
    } catch (err: any) {
      alert(`Calendar sync failed: ${err.message}`);
    } finally {
      setCalendarSyncing(false);
    }
  };

  /**
   * Obnova iz backup-a.
   *  - Novi format (`doit.backup`) → validira se pa obnavlja LOKALNO (radi i za gosta),
   *    pa se po želji gura u Firestore ako je korisnik prijavljen.
   *  - Stari format (`{ tasks, categories, ... }`) → ostaje podržan za postojeće fajlove.
   */
  const handleImportData = async (backupData: any) => {
    // === Novi (validirani) lokalni format ===
    if (backupData && typeof backupData === 'object' && backupData.format === 'doit.backup') {
      const validation = validateBackupPayload(backupData);
      if (!validation.valid) {
        triggerAppNotification({
          type: 'sync',
          title: 'Backup odbijen',
          message: validation.errors[0] ?? 'Fajl nije validan.',
        });
        return;
      }

      const { restored } = await restoreBackupPayloadAsync(backupData, { mode: 'replace' });
      // Osveži stanje iz localStorage-a + IndexedDB-a (fitnes)
      setTasks(storage.getTasks(currentUser?.uid));
      setCategories(storage.getCategories(currentUser?.uid));
      setFitnessEntries(await loadFitnessEntries(currentUser?.uid ?? null));

      triggerAppNotification({
        type: 'sync',
        title: 'Podaci vraćeni',
        message: `Obnovljeno ${restored} stavki iz backup-a.`,
      });

      // Cloud (opciono) — samo ako je prijavljen i ako fajl sadrži stare sekcije
      if (currentUser?.uid && backupData.tasks?.length) {
        for (const task of backupData.tasks) {
          await saveUserTaskToFirestore(currentUser.uid, { ...task });
        }
      }
      return;
    }

    // === Stari format ===
    if (!currentUser?.uid) { triggerAppNotification({ type: 'sync', title: 'Prijava potrebna', message: 'Za stari backup format prijavi se nalog.' }); return; }
    const uid = currentUser.uid;

    // Import categories
    if (backupData.categories?.length) {
      for (const cat of backupData.categories) {
        await saveUserCategoryToFirestore(uid, { ...cat });
      }
    }

    // Import tasks
    if (backupData.tasks?.length) {
      for (const task of backupData.tasks) {
        await saveUserTaskToFirestore(uid, { ...task });
      }
    }

    // Import fitness entries
    if (backupData.fitnessEntries?.length) {
      for (const entry of backupData.fitnessEntries) {
        await saveFitnessEntryToFirestore(uid, { ...entry, userId: uid });
      }
    }

    // Import profile
    if (backupData.userProfile) {
      const { id: _, ...profileData } = backupData.userProfile;
      await saveUserProfileToFirestore(uid, profileData as any);
    }

    triggerAppNotification({
      type: 'sync',
      title: 'Import završen',
      message: 'Svi podaci su vraćeni.',
    });
  };

  const handleClearData = async () => {
    localStorage.removeItem('doit_tasks_v2');
    localStorage.removeItem('doit_categories_v2');
    localStorage.removeItem('doit_user_profile');
    localStorage.removeItem('doit_fitness_entries');
    if (currentUser?.uid) {
      localStorage.removeItem(`doit_fitness_entries_${currentUser.uid}`);
      localStorage.removeItem(offlineQueueStorageKey(currentUser.uid));
    }
    localStorage.removeItem('doit_notification_logs_v2');
    localStorage.removeItem('doit_user_email_v2');
    localStorage.removeItem('doit_app_notifications_v1');
    localStorage.removeItem('doit_current_view');
    localStorage.removeItem('fitness-display-unit');
    await clearLocalData(currentUser?.uid ?? null);
    setTasks([]);
    setCategories(storage.getCategories());
    setFitnessEntries([]);
    clearNotifications();
    eventBus.emit('data:cleared', { cleared: true });
  };

  const handleDeleteAccount = async () => {
    if (!currentUser?.uid || (currentUser as AuthUser).isGuest || (currentUser as AuthUser).isLocal) return;
    try {
      // Delete from Firestore
      await deleteUserAccount(currentUser.uid);
      // Clear local storage
      handleClearData();
      // Sign out
      await handleLogout();
    } catch (err) {
      console.error('[Account] Delete failed:', err);
    }
  };

  return {
    theme,
    isLight,
    toggleTheme,
    handleLogout,
    handleExportData,
    handleExportTasksPDF,
    handleExportFitnessPDF,
    handleSyncToCalendar,
    calendarSyncing,
    handleImportData,
    handleClearData,
    handleDeleteAccount,
  };
}