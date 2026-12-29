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
import React from 'react';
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
import { Sparkles, LogIn, Lock } from 'lucide-react';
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

  return (
    <div className={`min-h-screen text-white transition-colors duration-200 relative overflow-x-hidden ${
      theme === 'light' ? 'bg-[#faf9f6]' : 'bg-[#0b0a09]'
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

      {/* Guest User Workspace Notice Banner */}
      {(currentUser as AuthUser)?.isGuest && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-4">
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white/[0.025] border border-white/[0.07] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-lg shrink-0 ${isLight ? 'bg-black/[0.04] text-gray-500' : 'bg-white/[0.05] text-white/50'}`}>
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <p className={`text-xs font-semibold ${isLight ? 'text-gray-700' : 'text-white/70'}`}>
                  Guest Mode Active • Local Storage Only (No Cloud Sync)
                </p>
                <p className={`text-[11px] mt-0.5 ${isLight ? 'text-gray-400' : 'text-white/35'}`}>
                  You can create and manage tasks on this device. Sign in to automatically sync and access your tasks across all your phones, tablets, and computers.
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsAuthModalOpen(true)}
              className="w-full sm:w-auto px-4 py-2 rounded-lg border border-[#c6a667]/35 text-[#c6a667] hover:bg-[#c6a667]/10 font-medium text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In to Sync</span>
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
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-4"
          >
            <div className="p-3.5 rounded-2xl bg-[#c6a667]/[0.07] border border-[#c6a667]/20 text-[#c6a667] text-xs font-medium flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{recurringBanner}</span>
              </div>
              <button
                onClick={() => setRecurringBanner(null)}
                className="text-[#c6a667]/60 hover:text-[#c6a667] ml-3 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Workspace */}
      <main className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 ${isPhoneLayout ? 'mobile-nav-spacer' : ''}`}>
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
