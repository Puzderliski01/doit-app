/**
 * DoIT — Obsidian Task & Deadline Suite
 * Ultra-luxurious, high-performance task management application.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Task,
  Category,
  ViewMode,
  AuthUser,
  FitnessEntry,
  UserProfile,
  Group,
  GroupTask,
} from './types';
import { storage } from './utils/storage';
import { DEFAULT_USER_PROFILE, DEFAULT_FITNESS_STATS } from './utils/fitness';
import { setLanguage } from './i18n';
import { startBackgroundPoller, stopBackgroundPoller } from './utils/backgroundNotifier';
import { useAppNotifications } from './features/notifications/useAppNotifications';
import { useHouseNotifications } from './features/notifications/useHouseNotifications';
import { useNativeReminders } from './features/notifications/useNativeReminders';
import { useNativeWidget } from './features/widget/useNativeWidget';
import { useNativeQuickActions } from './features/quickactions/useNativeQuickActions';
import { requestHouseTab } from './house/tabRequest';
import { useSettings } from './features/settings/useSettings';
import { eventBus } from './core/eventBus';
import { useTasks } from './features/tasks/useTasks';
import { useTaskFilters } from './features/tasks/useTaskFilters';
import { useTaskShortcuts } from './features/tasks/useTaskShortcuts';
import { useReminderEngine } from './features/notifications/useReminderEngine';
import { useAuthSession } from './features/auth/useAuthSession';
import { useFirestoreSync } from './features/sync/useFirestoreSync';
import { useOfflineQueue } from './features/sync/useOfflineQueue';
import { useFitness } from './features/fitness/useFitness';
import { useFitnessScreenNav } from './features/fitness/useFitnessScreenNav';
import { getHud, publishHud, type FocusSnapshot, summarizeFocus } from './core/hud';
import { summarizeTaskPulse } from './core/hud';
import { createStudyStore } from './features/study/service';
import { useNutrition } from './features/nutrition/useNutrition';
import { AppShell } from './features/workspace/AppShell';
import { AuthLoadingScreen, LoginGate } from './features/auth/AuthScreens';
import { LandingPage } from './components/LandingPage';
import { WEB_APP_HASH, isLandingHash } from './features/platform/landing';
import { trackAction, trackScreen } from './features/analytics/useAnalytics';
import {
  ensureHistoryEntry,
  listenPopstate,
  navigateView,
  routeToView,
} from './core/router';

import { getLocalAuthSession } from './firebase';

import { useHouse } from './house/store';
import { houseTasksForDay } from './house/taskBridge';
import { HOUSE_SHIFT_XP, houseXPSummary } from './house/xpBridge';

export default function App() {
  // Authentication State (currentUser/authLoading/authReady dolaze iz useAuthSession)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  // Faza 5 / 1: landing stranica na webu (`#/landing`) — pre auth gate-a
  const [showLanding, setShowLanding] = useState(() => {
    try {
      return typeof window !== 'undefined' && isLandingHash(window.location.hash);
    } catch {
      return false;
    }
  });

  // Persistence & Global State
  const [tasks, setTasks] = useState<Task[]>(() => {
    const localUser = getLocalAuthSession();
    return localUser ? storage.getTasks(localUser.uid) : [];
  });
  const [categories, setCategories] = useState<Category[]>(() => storage.getCategories());
  const [currentView, setCurrentView] = useState<ViewMode>(() => {
    // Hash ruta ima prioritet (back interceptor, duboke prečice); inače poslednji view.
    try {
      const fromHash = routeToView(window.location.hash);
      if (fromHash) return fromHash;
    } catch { /* ignore */ }
    try {
      const saved = localStorage.getItem('doit_current_view');
      if (saved === 'fitness') return 'fitness';
      if (saved === 'tasks') return 'tasks';
      if (saved === 'home') return 'home';
      if (saved === 'settings') return 'settings';
      if (saved === 'groups') return 'groups';
      if (saved === 'house') return 'house';
    } catch { /* ignore */ }
    return 'home';
  });

  // Sub-views within grouped views
  const [taskSubView, setTaskSubView] = useState<'list' | 'matrix' | 'groups' | 'kanban' | 'calendar' | 'house'>('list');
  const [fitnessSubView, setFitnessSubView] = useState<'dashboard' | 'trainer' | 'nutrition'>('dashboard');
  
  // Fitness ekrani: workout detail/trainer/overlay tokovi + pre-selected vežba
  const fitnessNav = useFitnessScreenNav();
  const { setPreSelectedExercise } = fitnessNav;

  // Persist current view + hash ruta (back interceptor za Android sistemsko dugme)
  useEffect(() => {
    localStorage.setItem('doit_current_view', currentView);
    // Dok je landing otvoren, ne prepisuj `#/landing` rutom glavnog view-a.
    if (!showLanding && !isLandingHash(window.location.hash)) navigateView(currentView);
  }, [currentView, showLanding]);

  // Landing hash sync (direktan ulazak na `#/landing`, link iz LoginPage, back).
  useEffect(() => {
    const syncLanding = () => {
      try {
        setShowLanding(isLandingHash(window.location.hash));
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('hashchange', syncLanding);
    window.addEventListener('popstate', syncLanding);
    return () => {
      window.removeEventListener('hashchange', syncLanding);
      window.removeEventListener('popstate', syncLanding);
    };
  }, []);

  // Faza 5 / 4: privatna analytics — posećeni ekrani (lokalno, uz opt-out).
  useEffect(() => {
    if (showLanding) trackScreen('landing');
    else trackScreen(currentView);
  }, [currentView, showLanding]);

  // Kuća = tasks view + house sub-tab (mapiranje iz legacy `#/house` hash-a ili localStorage)
  useEffect(() => {
    if (currentView === 'house') {
      setTaskSubView('house');
      setCurrentView('tasks');
    }
  }, [currentView]);

  // Popstate (Android back / strela) → vrati app na prethodni view umesto da ga "gasne".
  useEffect(() => {
    ensureHistoryEntry();
    const off = listenPopstate(() => {
      const fromHash = routeToView(window.location.hash);
      if (fromHash) {
        if (fromHash === 'house') {
          setTaskSubView('house');
          setCurrentView('tasks');
        } else {
          setCurrentView(fromHash);
        }
      }
    });
    return () => off();
  }, []);

  // Status bar akcije: CustomEvent-ovi iz AppStatusBar-a (doil:statusbar-navigate / -action).
  // `navigateView` piše hash bez popstate, pa App sam postavlja currentView + subview.
  useEffect(() => {
    const offNavigate = (e: Event) => {
      const view = (e as CustomEvent<{ view?: string }>).detail?.view;
      if (!view) return;
      const mapped = routeToView(`#/${view}`);
      if (mapped === 'house') {
        // Kuća = tasks view + house sub-tab
        setTaskSubView('house');
        setCurrentView('tasks');
      } else {
        setCurrentView(mapped);
      }
    };
    const offAction = (e: Event) => {
      const action = (e as CustomEvent<{ action?: string }>).detail?.action;
      if (action === 'focus') setCurrentView('study');
    };
    window.addEventListener('doit:statusbar-navigate', offNavigate as EventListener);
    window.addEventListener('doit:statusbar-action', offAction as EventListener);
    return () => {
      window.removeEventListener('doit:statusbar-navigate', offNavigate as EventListener);
      window.removeEventListener('doit:statusbar-action', offAction as EventListener);
    };
  }, []);

  const [userEmail, setUserEmail] = useState<string>(() => {
    const localUser = getLocalAuthSession();
    return localUser?.email || storage.getUserEmail();
  });
  const [lastSyncTime, setLastSyncTime] = useState<string>(() => storage.getLastSyncTime());

  // Auth: sesija uređaja + Firebase listener (currentUser, authLoading, authReady)
  const { currentUser, setCurrentUser, authLoading, authReady } = useAuthSession({ setUserEmail });

  // Faza 5 / 4: login ekran se beleži kao poseta (lokalna analytics).
  useEffect(() => {
    if (!showLanding && !authLoading && !currentUser) trackScreen('login');
  }, [showLanding, authLoading, currentUser]);

  // Start/stop background notification poller based on user login state
  useEffect(() => {
    if (currentUser && !(currentUser as AuthUser).isGuest && !(currentUser as AuthUser).isLocal) {
      startBackgroundPoller(currentUser.uid);
    }
    return () => stopBackgroundPoller();
  }, [currentUser?.uid]);

  // House (Kuća) cloud identitet — poveži kuću sa nalogom posle authReady
  const {
    s: houseState,
    completeShift,
    uncompleteShift,
    addListItems,
    setIdentity: setHouseIdentity,
  } = useHouse();
  useEffect(() => {
    if (!authReady) return;
    if (currentUser && !(currentUser as AuthUser).isGuest && !(currentUser as AuthUser).isLocal) {
      setHouseIdentity({
        uid: currentUser.uid,
        displayName: currentUser.displayName ?? null,
        email: currentUser.email ?? null,
      });
    } else {
      setHouseIdentity(null);
    }
  }, [authReady, currentUser, setHouseIdentity]);

  // Modal Dialog States
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);
  const [isDocsModalOpen, setIsDocsModalOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);

  // Fitness State
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const stored = localStorage.getItem('doit_user_profile');
      if (stored) {
        const parsed = JSON.parse(stored);
        const merged = { ...DEFAULT_USER_PROFILE, ...parsed };
        merged.fitnessStats = { ...DEFAULT_FITNESS_STATS, ...parsed.fitnessStats };
        if (!merged.fitnessStats.muscleRanks) {
          merged.fitnessStats.muscleRanks = { ...DEFAULT_FITNESS_STATS.muscleRanks };
        }
        return merged;
      }
    } catch { /* ignore */ }
    return DEFAULT_USER_PROFILE;
  });
  const [fitnessEntries, setFitnessEntries] = useState<FitnessEntry[]>([]);
  const [isExerciseLogModalOpen, setIsExerciseLogModalOpen] = useState(false);
  const [isFitnessOnboardingOpen, setIsFitnessOnboardingOpen] = useState(false);

  // Groups State
  const [userGroups, setUserGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [allGroupTasks, setAllGroupTasks] = useState<GroupTask[]>([]);

  // Nutrition: obroci + dnevni target (localStorage preko useNutrition)
  const nutrition = useNutrition();
  const [isTaskBreakdownOpen, setIsTaskBreakdownOpen] = useState(false);
  const [breakdownTaskTitle, setBreakdownTaskTitle] = useState('');
  const [breakdownTaskDesc, setBreakdownTaskDesc] = useState('');

  // Apply language from user profile
  useEffect(() => {
    if (userProfile.language) {
      setLanguage(userProfile.language as 'en' | 'sr' | 'de' | 'fr' | 'es' | 'pt' | 'ru' | 'zh' | 'ar' | 'tr');
    }
  }, [userProfile.language]);

  // Lock body scroll when any modal is open
  useEffect(() => {
    const anyModalOpen = isTaskModalOpen || isNotifModalOpen || isDocsModalOpen || isAuthModalOpen || isExerciseLogModalOpen || isFitnessOnboardingOpen || isTaskBreakdownOpen;
    if (anyModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isTaskModalOpen, isNotifModalOpen, isDocsModalOpen, isAuthModalOpen, isExerciseLogModalOpen, isFitnessOnboardingOpen, isTaskBreakdownOpen]);

  // Whether the current user can sync to Firestore (only real Firebase-authenticated users)
  const canSyncToFirestore = currentUser && !(currentUser as AuthUser).isGuest && !(currentUser as AuthUser).isLocal;

  // Track pending local writes that haven't been confirmed by Firestore yet
  // (optimistic overlay za Firestore subscriptions; puni ih useOfflineQueue).
  const pendingWritesRef = useRef<Map<string, Task>>(new Map());
  const pendingDeletesRef = useRef<Set<string>>(new Set());
  const pendingFitnessWritesRef = useRef<Map<string, FitnessEntry>>(new Map());
  const pendingFitnessDeletesRef = useRef<Set<string>>(new Set());

  // Toasti, notification center, email logovi, push i online/offline detekcija
  const notifications = useAppNotifications({
    currentUser,
    tasks,
    userEmail,
    onNavigate: setCurrentView,
    onOpenTask: (task) => {
      setEditingTask(task);
      setIsTaskModalOpen(true);
    },
  });
  const {
    appNotifications,
    activeToasts,
    isOnline,
    triggerAppNotification,
    handleDismissToast,
    handleToastAction,
    logReminderEmail,
  } = notifications;

  // Offline-first red za Firestore upise (Faza 3 / 4): koalescencija, retry/backoff, flush.
  const offlineQueue = useOfflineQueue({
    currentUser,
    isOnline,
    pendingWritesRef,
    pendingDeletesRef,
    pendingFitnessWritesRef,
    pendingFitnessDeletesRef,
    onFlushed: (count) => {
      triggerAppNotification({
        type: 'sync',
        title: '☁️ Offline Queue Synced',
        message: `Synchronized ${count} queued ${count === 1 ? 'change' : 'changes'} with cloud database.`,
      });
    },
  });

  // House događaji (tvoj red, pasus, "u marketu") → app notifikacije
  useHouseNotifications(triggerAppNotification);

  // Native podsetnici (Capacitor Local Notifications): rokovi zadataka + kućne smene
  useNativeReminders({
    tasks,
    onOpenTask: (taskId) => {
      const target = tasks.find((t) => t.id === taskId);
      if (target) {
        setEditingTask(target);
        setIsTaskModalOpen(true);
      } else {
        setCurrentView('tasks');
      }
    },
    onOpenHouse: () => setCurrentView('house'),
  });

  // Android home screen widget: današnji zadaci + „u kupovini sam" dugme
  useNativeWidget({
    tasks,
    onOpenTask: (taskId) => {
      const target = tasks.find((t) => t.id === taskId);
      if (target) {
        setEditingTask(target);
        setIsTaskModalOpen(true);
      } else if (taskId.startsWith('house:')) {
        setCurrentView('house');
      } else {
        setCurrentView('tasks');
      }
    },
  });

  // Android app shortcuts (dugi pritisak na ikonicu): novi zadatak / lista za kupovinu
  useNativeQuickActions({
    onNewTask: () => {
      setEditingTask(null);
      setIsTaskModalOpen(true);
    },
    onOpenShoppingList: () => {
      requestHouseTab('lista');
      setTaskSubView('house');
      setCurrentView('tasks');
    },
  });

  // Firestore sync: subscriptions, migracije, polling, localStorage cache
  useFirestoreSync({
    authReady,
    currentUser,
    tasks,
    setTasks,
    categories,
    setCategories,
    userEmail,
    userProfile,
    setUserProfile,
    fitnessEntries,
    setFitnessEntries,
    userGroups,
    setUserGroups,
    setAllGroupTasks,
    setLastSyncTime,
    hydrateAppNotifications: notifications.hydrateAppNotifications,
    pendingWritesRef,
    pendingDeletesRef,
    pendingFitnessWritesRef,
    pendingFitnessDeletesRef,
    offlineQueue,
  });

  // Kućne smene danas kao virtualni zadaci u glavnoj listi (Faza 2: Zadaci ↔ Kuća)
  const houseTasks = useMemo(() => houseTasksForDay(houseState), [houseState]);
  // Kućni XP/bodovi za jedinstveni profil (Faza 2: Zadaci ↔ Fitnes)
  const houseSummary = useMemo(() => houseXPSummary(houseState), [houseState]);
  const handleToggleHouseTask = useCallback((task: Task) => {
    if (!task.houseTaskId || !task.houseShiftKey) return;
    if (task.completed) {
      uncompleteShift(task.houseTaskId, task.houseShiftKey);
    } else {
      completeShift(task.houseTaskId, task.houseShiftKey);
      trackAction('house_shift_done');
      triggerAppNotification({
        type: 'achievement',
        title: '🏠 Kućna smena završena',
        message: `+${HOUSE_SHIFT_XP} XP · ${task.title}`,
      });
    }
  }, [completeShift, uncompleteShift, triggerAppNotification]);

  // Ishrana ↔ Lista (Faza 2): stavke iz nedeljnog plana / AI plana idu u kućnu listu
  const handleAddShoppingItems = useCallback((names: string[]) => {
    if (names.length === 0) return;
    addListItems(names);
    trackAction('shopping_item_added');
    triggerAppNotification({
      type: 'house',
      title: '🛒 Dodato u listu za kupovinu',
      message: `${names.length} ${names.length === 1 ? 'stavka' : names.length < 5 ? 'stavke' : 'stavki'}: ${names.join(', ')}`,
      actionLabel: 'Otvori Kuću',
      actionType: 'open_house',
    });
  }, [addListItems, triggerAppNotification]);

  // Task filteri, pretraga, bulk/shortcuts stanje i izvedeni memo-i (useTaskFilters)
  const taskFilters = useTaskFilters({
    tasks,
    allGroupTasks,
    userGroups,
    userProfile,
    categories,
    houseTasks,
  });
  const {
    sortOrder, setSortOrder,
    recurringBanner, setRecurringBanner,
    bulkMode, setBulkMode,
    selectedTasks, setSelectedTasks,
    showShortcuts, setShowShortcuts,
    mergedTasks,
    filteredTasks,
  } = taskFilters;

  // Keyboard shortcuts (N, /, B, D, 1–5, Esc) — globalni listener
  useTaskShortcuts({
    currentView,
    bulkMode,
    setBulkMode,
    setSelectedTasks,
    showShortcuts,
    setShowShortcuts,
    setSortOrder,
    setTaskSubView,
    setEditingTask,
    setIsTaskModalOpen,
  });

  // Background deadline & reminder checker (svakih 25s)
  useReminderEngine({ tasks, setTasks, userEmail, logReminderEmail });
  // Tasks: CRUD + Firestore sync + bulk + timeri + podzadaci + šabloni
  const taskActions = useTasks({
    currentUser,
    canSyncToFirestore: !!canSyncToFirestore,
    tasks,
    setTasks,
    categories,
    userEmail,
    editingTask,
    setEditingTask,
    setIsTaskModalOpen,
    setRecurringBanner,
    filteredTasks,
    offlineQueue,
    triggerAppNotification,
    bulkMode,
    setBulkMode,
    selectedTasks,
    setSelectedTasks,
    onToggleHouseTask: handleToggleHouseTask,
  });

  // Fitness: trening upis/brisanje (local + Firestore sync), onboarding, odabir vežbe
  const fitness = useFitness({
    currentUser,
    canSyncToFirestore: !!canSyncToFirestore,
    setFitnessEntries,
    setUserProfile,
    offlineQueue,
    triggerAppNotification,
    setCurrentView,
    setIsFitnessOnboardingOpen,
    setPreSelectedExercise,
    setIsExerciseLogModalOpen,
  });

  // Settings: tema, logout, backup/PDF/calendar sync, clear data, brisanje računa
  const settings = useSettings({
    currentUser,
    mergedTasks,
    categories,
    fitnessEntries,
    userProfile,
    triggerAppNotification,
    clearNotifications: notifications.clearNotifications,
    setUser: setCurrentUser,
    setTasks,
    setCategories,
    setFitnessEntries,
    closeAuthModal: () => setIsAuthModalOpen(false),
  });

  // HUD (status bar): task pulse, notifikacije, fokus snapshot, online stanje.
  // Fokus se iz studyStore izračunava izvan Rendra (snapshot + 1Hz polling u AppStatusBar-u).
  useEffect(() => {
    const pulse = summarizeTaskPulse(tasks);
    const unread = appNotifications.filter(n => !n.read).length;
    publishHud({ tasks: pulse, unread, online: isOnline });
  }, [tasks, appNotifications, isOnline]);

  useEffect(() => {
    const store = createStudyStore();
    const refreshFocus = () => {
      const state = store.load(currentUser?.uid ?? null);
      const focus: FocusSnapshot | null = summarizeFocus(state);
      publishHud({ focus });
    };
    refreshFocus();
    const unsubTasks = eventBus.on('tasks:changed', refreshFocus);
    const unsubSessions = eventBus.on('study:session-completed', refreshFocus);
    const unsubPomodoro = eventBus.on('study:focus-completed', refreshFocus);
    return () => {
      unsubTasks();
      unsubSessions();
      unsubPomodoro();
    };
  }, [currentUser?.uid]);

  // Faza 5 / 1: web landing („Preuzmi app" + „Otvori na webu") pre auth gate-a.
  if (showLanding) {
    return (
      <LandingPage
        onOpenWeb={() => {
          try {
            window.location.hash = WEB_APP_HASH;
          } catch {
            /* ignore */
          }
          setShowLanding(false);
        }}
      />
    );
  }

  // If restoring existing device session, show sleek obsidian loader
  if (authLoading && !currentUser) {
    return <AuthLoadingScreen />;
  }

  // First Screen: Show Login Page if no user is signed in and no guest session active
  if (!currentUser) {
    return <LoginGate setCurrentUser={setCurrentUser} setUserEmail={setUserEmail} />;
  }
  return (
    <AppShell
      currentView={currentView}
      setCurrentView={setCurrentView}
      currentUser={currentUser}
      userEmail={userEmail}
      tasks={tasks}
      categories={categories}
      fitnessEntries={fitnessEntries}
      userProfile={userProfile}
      userGroups={userGroups}
      selectedGroup={selectedGroup}
      setSelectedGroup={setSelectedGroup}
      canSyncToFirestore={!!canSyncToFirestore}
      lastSyncTime={lastSyncTime}
      pendingQueueCount={offlineQueue.pendingCount}
      taskFilters={taskFilters}
      taskActions={taskActions}
      notifications={notifications}
      fitness={fitness}
      nutrition={nutrition}
      settings={settings}
      setTasks={setTasks}
      setCategories={setCategories}
      setUserProfile={setUserProfile}
      setUserEmail={setUserEmail}
      setCurrentUser={setCurrentUser}
      setBreakdownTaskTitle={setBreakdownTaskTitle}
      setBreakdownTaskDesc={setBreakdownTaskDesc}
      taskSubView={taskSubView}
      setTaskSubView={setTaskSubView}
      fitnessSubView={fitnessSubView}
      setFitnessSubView={setFitnessSubView}
      isStatsOpen={isStatsOpen}
      setIsStatsOpen={setIsStatsOpen}
      isTemplatesOpen={isTemplatesOpen}
      setIsTemplatesOpen={setIsTemplatesOpen}
      isTaskModalOpen={isTaskModalOpen}
      setIsTaskModalOpen={setIsTaskModalOpen}
      editingTask={editingTask}
      setEditingTask={setEditingTask}
      isNotifModalOpen={isNotifModalOpen}
      setIsNotifModalOpen={setIsNotifModalOpen}
      isDocsModalOpen={isDocsModalOpen}
      setIsDocsModalOpen={setIsDocsModalOpen}
      isAuthModalOpen={isAuthModalOpen}
      setIsAuthModalOpen={setIsAuthModalOpen}
      isExerciseLogModalOpen={isExerciseLogModalOpen}
      setIsExerciseLogModalOpen={setIsExerciseLogModalOpen}
      isFitnessOnboardingOpen={isFitnessOnboardingOpen}
      setIsFitnessOnboardingOpen={setIsFitnessOnboardingOpen}
      isTaskBreakdownOpen={isTaskBreakdownOpen}
      setIsTaskBreakdownOpen={setIsTaskBreakdownOpen}
      breakdownTaskTitle={breakdownTaskTitle}
      breakdownTaskDesc={breakdownTaskDesc}
      fitnessNav={fitnessNav}
      houseSummary={houseSummary}
      houseList={houseState.list}
      onAddShoppingItems={handleAddShoppingItems}
    />
  );
}