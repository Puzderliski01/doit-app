/**
 * DoIT — Features/Workspace (shell)
 *
 * Signed-in app shell izdvojen iz App.tsx: root tema wrapper, OfflineIndicator,
 * Navbar, guest banner, recurring banner, <main> sa AppWorkspace-om, AppModals,
 * NotificationToastContainer i MobileNav.
 * App prosleđuje state i hook rezultate; AppShell ih dalje prosleđuje
 * AppWorkspace/AppModals objektima (taskFilters, taskActions, notifications,
 * fitness, nutrition, settings).
 */
import React, { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type {
  AuthUser,
  Category,
  FitnessEntry,
  Group,
  Task,
  UserProfile,
  ViewMode,
} from '../../types';
import type { User } from 'firebase/auth';
import { Navbar } from '../../components/Navbar';
import { MobileNav } from '../../components/MobileNav';
import { NotificationToastContainer } from '../../components/NotificationToastContainer';
import { OfflineIndicator } from '../../components/OfflineIndicator';
import { useLayoutMode } from '../platform/useLayoutMode';
import { AppWorkspace } from './AppWorkspace';
import { AppModals } from '../modals/AppModals';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, LogIn, Lock, X } from 'lucide-react';
import { pickText } from '../../i18n';
import type { useTaskFilters } from '../tasks/useTaskFilters';
import type { useTasks } from '../tasks/useTasks';
import type { useAppNotifications } from '../notifications/useAppNotifications';
import type { useFitness } from '../fitness/useFitness';
import type { FitnessScreenNav } from '../fitness/useFitnessScreenNav';
import type { useNutrition } from '../nutrition/useNutrition';
import type { useSettings } from '../settings/useSettings';
import type { HouseXPSummary } from '../../house/xpBridge';
import type { ShoppingListItem } from '../../house/types';

type TaskSubView = 'list' | 'matrix' | 'groups' | 'kanban' | 'calendar' | 'house';
type FitnessSubView = 'dashboard' | 'trainer' | 'nutrition';

export interface AppShellProps {
  currentView: ViewMode;
  setCurrentView: Dispatch<SetStateAction<ViewMode>>;
  currentUser: AuthUser | User | null;
  userEmail: string;
  tasks: Task[];
  categories: Category[];
  fitnessEntries: FitnessEntry[];
  userProfile: UserProfile;
  userGroups: Group[];
  selectedGroup: Group | null;
  setSelectedGroup: Dispatch<SetStateAction<Group | null>>;
  canSyncToFirestore: boolean;
  lastSyncTime: string;
  /** Broj promena u offline queue-u (Faza 3 / 4). */
  pendingQueueCount?: number;
  taskFilters: ReturnType<typeof useTaskFilters>;
  taskActions: ReturnType<typeof useTasks>;
  notifications: ReturnType<typeof useAppNotifications>;
  fitness: ReturnType<typeof useFitness>;
  nutrition: ReturnType<typeof useNutrition>;
  settings: ReturnType<typeof useSettings>;
  setTasks: Dispatch<SetStateAction<Task[]>>;
  setCategories: Dispatch<SetStateAction<Category[]>>;
  setUserProfile: Dispatch<SetStateAction<UserProfile>>;
  setUserEmail: Dispatch<SetStateAction<string>>;
  setCurrentUser: Dispatch<SetStateAction<AuthUser | User | null>>;
  setBreakdownTaskTitle: Dispatch<SetStateAction<string>>;
  setBreakdownTaskDesc: Dispatch<SetStateAction<string>>;
  taskSubView: TaskSubView;
  setTaskSubView: (view: TaskSubView) => void;
  fitnessSubView: FitnessSubView;
  setFitnessSubView: (view: FitnessSubView) => void;
  isStatsOpen: boolean;
  setIsStatsOpen: Dispatch<SetStateAction<boolean>>;
  isTemplatesOpen: boolean;
  setIsTemplatesOpen: Dispatch<SetStateAction<boolean>>;
  isTaskModalOpen: boolean;
  setIsTaskModalOpen: Dispatch<SetStateAction<boolean>>;
  editingTask: Task | null;
  setEditingTask: Dispatch<SetStateAction<Task | null>>;
  isNotifModalOpen: boolean;
  setIsNotifModalOpen: Dispatch<SetStateAction<boolean>>;
  isDocsModalOpen: boolean;
  setIsDocsModalOpen: Dispatch<SetStateAction<boolean>>;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: Dispatch<SetStateAction<boolean>>;
  isExerciseLogModalOpen: boolean;
  setIsExerciseLogModalOpen: Dispatch<SetStateAction<boolean>>;
  isFitnessOnboardingOpen: boolean;
  setIsFitnessOnboardingOpen: Dispatch<SetStateAction<boolean>>;
  isTaskBreakdownOpen: boolean;
  setIsTaskBreakdownOpen: Dispatch<SetStateAction<boolean>>;
  breakdownTaskTitle: string;
  breakdownTaskDesc: string;
  fitnessNav: FitnessScreenNav;
  houseSummary: HouseXPSummary;
  /** Kućna lista za kupovinu — dedupe pri dodavanju iz plana ishrane (Faza 2: Ishrana ↔ Lista) */
  houseList: ShoppingListItem[];
  onAddShoppingItems: (names: string[]) => void;
}

export function AppShell({
  currentView,
  setCurrentView,
  currentUser,
  userEmail,
  tasks,
  categories,
  fitnessEntries,
  userProfile,
  userGroups,
  selectedGroup,
  setSelectedGroup,
  canSyncToFirestore,
  lastSyncTime,
  pendingQueueCount = 0,
  taskFilters,
  taskActions,
  notifications,
  fitness,
  nutrition,
  settings,
  setTasks,
  setCategories,
  setUserProfile,
  setUserEmail,
  setCurrentUser,
  setBreakdownTaskTitle,
  setBreakdownTaskDesc,
  taskSubView,
  setTaskSubView,
  fitnessSubView,
  setFitnessSubView,
  isStatsOpen,
  setIsStatsOpen,
  isTemplatesOpen,
  setIsTemplatesOpen,
  isTaskModalOpen,
  setIsTaskModalOpen,
  editingTask,
  setEditingTask,
  isNotifModalOpen,
  setIsNotifModalOpen,
  isDocsModalOpen,
  setIsDocsModalOpen,
  isAuthModalOpen,
  setIsAuthModalOpen,
  isExerciseLogModalOpen,
  setIsExerciseLogModalOpen,
  isFitnessOnboardingOpen,
  setIsFitnessOnboardingOpen,
  isTaskBreakdownOpen,
  setIsTaskBreakdownOpen,
  breakdownTaskTitle,
  breakdownTaskDesc,
  fitnessNav,
  houseSummary,
  houseList,
  onAddShoppingItems,
}: AppShellProps) {
  const layoutMode = useLayoutMode();
  const isPhoneLayout = layoutMode === 'phone';
  const { theme, isLight, toggleTheme } = settings;
  const { recurringBanner, setRecurringBanner } = taskFilters;
  const { appNotifications, activeToasts, isOnline, handleDismissToast, handleToastAction } = notifications;
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('doit_guest_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const dismissGuestBanner = () => {
    setGuestBannerDismissed(true);
    try {
      sessionStorage.setItem('doit_guest_banner_dismissed', '1');
    } catch {
      // ignore storage errors
    }
  };
  const isGuestUser = !!(currentUser as AuthUser)?.isGuest;

  return (
    <div className={`min-h-screen transition-colors duration-200 relative overflow-x-hidden ${
      theme === 'light' ? 'bg-[#faf9f6] text-[#1a1917]' : 'bg-[#0b0a09] text-[#f5f2ec]'
    }`}>

      {/* Offline Indicator */}
      <OfflineIndicator isOnline={isOnline} theme={theme} pendingCount={pendingQueueCount} />

      {/* Main Header Navigation — desktop uvek, telefon nikad */}
      {!isPhoneLayout && (
        <Navbar
          currentView={currentView}
          onViewChange={(v) => setCurrentView(v as ViewMode)}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenNewTask={() => {
            setEditingTask(null);
            setIsTaskModalOpen(true);
          }}
          onLogWorkout={() => fitnessNav.setShowWorkoutMode(true)}
          onOpenNotifications={() => setIsNotifModalOpen(true)}
          onOpenDocs={() => setIsDocsModalOpen(true)}
          unreadNotifsCount={appNotifications.filter(n => !n.read).length}
          lastSyncTime={lastSyncTime}
          isOnline={isOnline}
          currentUser={currentUser}
          onOpenAuth={() => setIsAuthModalOpen(true)}
        />
      )}

      {/* Guest User Workspace Notice Banner — kompaktan, lokalizovan, može da se zatvori */}
      {isGuestUser && !guestBannerDismissed && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-3">
          <div className={`px-3 py-2 sm:px-4 rounded-xl border flex items-center gap-2.5 ${
            isLight
              ? 'bg-white border-black/[0.06] text-stone-700'
              : 'bg-white/[0.03] border-white/[0.08] text-white/70'
          }`}>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              isLight ? 'bg-[#c6a667]/12 text-[#7a6233]' : 'bg-white/[0.05] text-[#c6a667]'
            }`}>
              <Lock className="w-3.5 h-3.5" />
            </div>
            <div className="flex-1 min-w-0">
              <p
                className="text-[11px] sm:text-xs font-semibold truncate"
                title={pickText('Gost režim · podaci se čuvaju samo na ovom uređaju', 'Guest mode · data is stored on this device only')}
              >
                {pickText('Gost režim · čuva se lokalno', 'Guest mode · saved locally')}
              </p>
              <p className={`text-[10px] mt-0.5 hidden sm:block ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                {pickText('Prijavi se za automatsku sinhronizaciju na svim uređajima.', 'Sign in to sync automatically across all your devices.')}
              </p>
            </div>
            <button
              onClick={() => setIsAuthModalOpen(true)}
              className={`shrink-0 min-h-9 px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#c6a667]/40 font-medium text-[11px] sm:text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                isLight ? 'text-[#7a6233] hover:bg-[#c6a667]/10' : 'text-[#c6a667] hover:bg-[#c6a667]/10'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{pickText('Prijavi se', 'Sign in')}</span>
            </button>
            <button
              onClick={dismissGuestBanner}
              aria-label={pickText('Zatvori obaveštenje', 'Dismiss notice')}
              className={`shrink-0 min-h-9 w-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                isLight ? 'text-stone-400 hover:text-stone-600 hover:bg-black/[0.03]' : 'text-white/35 hover:text-white/60 hover:bg-white/[0.05]'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Recurring Task Auto-Schedule Toast Banner */}
      <AnimatePresence>
        {recurringBanner && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-3"
          >
            <div className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
              isLight
                ? 'bg-[#c6a667]/[0.08] border-[#c6a667]/25 text-[#7a6233]'
                : 'bg-[#c6a667]/[0.07] border-[#c6a667]/20 text-[#c6a667]'
            }`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span className="min-w-0">{recurringBanner}</span>
              </div>
              <button
                onClick={() => setRecurringBanner(null)}
                aria-label={pickText('Zatvori obaveštenje', 'Dismiss notice')}
                className={`shrink-0 min-h-8 min-w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  isLight ? 'text-[#7a6233]/70 hover:text-[#7a6233] hover:bg-[#c6a667]/10' : 'text-[#c6a667]/60 hover:text-[#c6a667] hover:bg-[#c6a667]/10'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Workspace */}
      <main className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 ${isPhoneLayout ? 'mobile-nav-spacer' : ''}`}>
        <AppWorkspace
          currentView={currentView}
          theme={theme}
          isLight={isLight}
          currentUser={currentUser}
          userEmail={userEmail}
          tasks={tasks}
          categories={categories}
          fitnessEntries={fitnessEntries}
          userProfile={userProfile}
          userGroups={userGroups}
          selectedGroup={selectedGroup}
          setSelectedGroup={setSelectedGroup}
          canSyncToFirestore={canSyncToFirestore}
          lastSyncTime={lastSyncTime}
          pendingQueueCount={pendingQueueCount}
          taskFilters={taskFilters}
          taskActions={taskActions}
          notifications={notifications}
          fitness={fitness}
          nutrition={nutrition}
          settings={settings}
          setCurrentView={setCurrentView}
          taskSubView={taskSubView}
          setTaskSubView={setTaskSubView}
          fitnessSubView={fitnessSubView}
          setFitnessSubView={setFitnessSubView}
          isStatsOpen={isStatsOpen}
          setIsStatsOpen={setIsStatsOpen}
          isTemplatesOpen={isTemplatesOpen}
          setIsTemplatesOpen={setIsTemplatesOpen}
          {...fitnessNav}
          setIsExerciseLogModalOpen={setIsExerciseLogModalOpen}
          setIsFitnessOnboardingOpen={setIsFitnessOnboardingOpen}
          setEditingTask={setEditingTask}
          setIsTaskModalOpen={setIsTaskModalOpen}
          setIsNotifModalOpen={setIsNotifModalOpen}
          setIsDocsModalOpen={setIsDocsModalOpen}
          setIsAuthModalOpen={setIsAuthModalOpen}
          setBreakdownTaskTitle={setBreakdownTaskTitle}
          setBreakdownTaskDesc={setBreakdownTaskDesc}
          setIsTaskBreakdownOpen={setIsTaskBreakdownOpen}
          setUserProfile={setUserProfile}
          setCategories={setCategories}
          setUserEmail={setUserEmail}
          houseSummary={houseSummary}
          houseList={houseList}
          onAddShoppingItems={onAddShoppingItems}
        />
      </main>

      {/* Modali: task form, notifikacije, docs, auth, exercise log, onboarding, breakdown */}
      <AppModals
        theme={theme}
        currentUser={currentUser}
        setCurrentUser={setCurrentUser}
        tasks={tasks}
        setTasks={setTasks}
        categories={categories}
        setCategories={setCategories}
        userEmail={userEmail}
        setUserEmail={setUserEmail}
        userProfile={userProfile}
        notifications={notifications}
        editingTask={editingTask}
        setEditingTask={setEditingTask}
        isTaskModalOpen={isTaskModalOpen}
        setIsTaskModalOpen={setIsTaskModalOpen}
        isNotifModalOpen={isNotifModalOpen}
        setIsNotifModalOpen={setIsNotifModalOpen}
        isDocsModalOpen={isDocsModalOpen}
        setIsDocsModalOpen={setIsDocsModalOpen}
        isAuthModalOpen={isAuthModalOpen}
        setIsAuthModalOpen={setIsAuthModalOpen}
        isExerciseLogModalOpen={isExerciseLogModalOpen}
        setIsExerciseLogModalOpen={setIsExerciseLogModalOpen}
        preSelectedExercise={fitnessNav.preSelectedExercise}
        setPreSelectedExercise={fitnessNav.setPreSelectedExercise}
        isFitnessOnboardingOpen={isFitnessOnboardingOpen}
        setIsFitnessOnboardingOpen={setIsFitnessOnboardingOpen}
        isTaskBreakdownOpen={isTaskBreakdownOpen}
        setIsTaskBreakdownOpen={setIsTaskBreakdownOpen}
        breakdownTaskTitle={breakdownTaskTitle}
        breakdownTaskDesc={breakdownTaskDesc}
        onSaveTask={taskActions.handleSaveTask}
        onSaveFitnessEntry={fitness.handleSaveFitnessEntry}
        onFitnessOnboardingComplete={fitness.handleFitnessOnboardingComplete}
        onLogout={settings.handleLogout}
      />

      {/* In-App Floating Toast Notifications (Live alerts only, never historical unread spam) */}
      <NotificationToastContainer
        notifications={activeToasts}
        onDismiss={handleDismissToast}
        onAction={handleToastAction}
        theme={theme}
      />

      {/* Bottom Mobile Navigation — samo na telefonu */}
      {isPhoneLayout && (
        <MobileNav
          currentView={currentView}
          onViewChange={(v) => setCurrentView(v as ViewMode)}
          onNewTask={() => {
            setEditingTask(null);
            setIsTaskModalOpen(true);
          }}
          onLogWorkout={() => fitnessNav.setShowWorkoutMode(true)}
          theme={theme}
        />
      )}
    </div>
  );
}
