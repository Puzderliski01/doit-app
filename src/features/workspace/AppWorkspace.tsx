/**
 * DoIT — Features/Workspace (view)
 *
 * Glavni workspace izdvojen iz App.tsx: svi view blokovi unutar <main>
 * (Home, House, Study, Browse, WorkoutDetail, TrainerProfile, Tasks, Fitness,
 * Meal, Rewards, Settings) + fitness overlay ekrani (GetReady,
 * ExerciseInProgress, Congratulation, WorkoutMode).
 * App ubacuje sve hook-ove kao grupisane objekte, bez prop drilling-a po polju.
 */
import React, { lazy, Suspense } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type {
  AuthUser,
  Category,
  Exercise,
  FitnessEntry,
  Group,
  Task,
  UserProfile,
  ViewMode,
} from '../../types';
import type { User } from 'firebase/auth';
import { HomeScreen } from '../../components/HomeScreen';
import { BrowseScreen } from '../../components/BrowseScreen';
import { GetReadyScreen } from '../../components/GetReadyScreen';
import { CongratulationScreen } from '../../components/CongratulationScreen';
import { WorkoutDetail } from '../../components/WorkoutDetail';
import { ExerciseInProgress } from '../../components/ExerciseInProgress';
import { TrainerProfile } from '../../components/TrainerProfile';
import { WorkoutMode } from '../../components/WorkoutMode';
import type { useTaskFilters } from '../tasks/useTaskFilters';
import type { useTasks } from '../tasks/useTasks';
import type { useAppNotifications } from '../notifications/useAppNotifications';
import type { useFitness } from '../fitness/useFitness';
import type { useNutrition } from '../nutrition/useNutrition';
import type { useSettings } from '../settings/useSettings';
import type { HouseXPSummary } from '../../house/xpBridge';
import type { ShoppingListItem } from '../../house/types';

const StudyView = lazy(() => import('../study/StudyView').then(m => ({ default: m.StudyView })));
const TasksView = lazy(() => import('../tasks/TasksView').then(m => ({ default: m.TasksView })));
const FitnessView = lazy(() => import('../fitness/FitnessView').then(m => ({ default: m.FitnessView })));
const NutritionView = lazy(() => import('../nutrition/NutritionView').then(m => ({ default: m.NutritionView })));
const Leaderboard = lazy(() => import('../../components/Leaderboard').then(m => ({ default: m.Leaderboard })));
const Settings = lazy(() => import('../../components/Settings').then(m => ({ default: m.Settings })));
const SyncStatus = lazy(() => import('../../components/SyncStatus').then(m => ({ default: m.SyncStatus })));

type TaskSubView = 'list' | 'matrix' | 'groups' | 'kanban' | 'calendar' | 'house';
type FitnessSubView = 'dashboard' | 'trainer' | 'nutrition';

export interface AppWorkspaceProps {
  currentView: ViewMode;
  theme: 'dark' | 'light';
  isLight: boolean;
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
  setCurrentView: Dispatch<SetStateAction<ViewMode>>;
  taskSubView: TaskSubView;
  setTaskSubView: (view: TaskSubView) => void;
  fitnessSubView: FitnessSubView;
  setFitnessSubView: (view: FitnessSubView) => void;
  isStatsOpen: boolean;
  setIsStatsOpen: Dispatch<SetStateAction<boolean>>;
  isTemplatesOpen: boolean;
  setIsTemplatesOpen: Dispatch<SetStateAction<boolean>>;
  showWorkoutDetail: boolean;
  setShowWorkoutDetail: Dispatch<SetStateAction<boolean>>;
  selectedWorkoutId: string | null;
  setSelectedWorkoutId: Dispatch<SetStateAction<string | null>>;
  showTrainerProfile: boolean;
  setShowTrainerProfile: Dispatch<SetStateAction<boolean>>;
  selectedTrainerId: string | null;
  setSelectedTrainerId: Dispatch<SetStateAction<string | null>>;
  showGetReady: boolean;
  showExerciseInProgress: boolean;
  setShowExerciseInProgress: Dispatch<SetStateAction<boolean>>;
  currentExerciseIndex: number;
  setCurrentExerciseIndex: Dispatch<SetStateAction<number>>;
  showCongratulation: boolean;
  setShowCongratulation: Dispatch<SetStateAction<boolean>>;
  showWorkoutMode: boolean;
  setShowWorkoutMode: Dispatch<SetStateAction<boolean>>;
  setPreSelectedExercise: Dispatch<SetStateAction<Exercise | null>>;
  setIsExerciseLogModalOpen: Dispatch<SetStateAction<boolean>>;
  setIsFitnessOnboardingOpen: Dispatch<SetStateAction<boolean>>;
  setEditingTask: Dispatch<SetStateAction<Task | null>>;
  setIsTaskModalOpen: Dispatch<SetStateAction<boolean>>;
  setIsNotifModalOpen: Dispatch<SetStateAction<boolean>>;
  setIsDocsModalOpen: Dispatch<SetStateAction<boolean>>;
  setIsAuthModalOpen: Dispatch<SetStateAction<boolean>>;
  setBreakdownTaskTitle: Dispatch<SetStateAction<string>>;
  setBreakdownTaskDesc: Dispatch<SetStateAction<string>>;
  setIsTaskBreakdownOpen: Dispatch<SetStateAction<boolean>>;
  setUserProfile: Dispatch<SetStateAction<UserProfile>>;
  setCategories: Dispatch<SetStateAction<Category[]>>;
  setUserEmail: Dispatch<SetStateAction<string>>;
  houseSummary: HouseXPSummary;
  houseList: ShoppingListItem[];
  onAddShoppingItems: (names: string[]) => void;
}

export function AppWorkspace({
  currentView,
  theme,
  isLight,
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
  setCurrentView,
  taskSubView,
  setTaskSubView,
  fitnessSubView,
  setFitnessSubView,
  isStatsOpen,
  setIsStatsOpen,
  isTemplatesOpen,
  setIsTemplatesOpen,
  showWorkoutDetail,
  setShowWorkoutDetail,
  selectedWorkoutId,
  setSelectedWorkoutId,
  showTrainerProfile,
  setShowTrainerProfile,
  selectedTrainerId,
  setSelectedTrainerId,
  showGetReady,
  showExerciseInProgress,
  setShowExerciseInProgress,
  currentExerciseIndex,
  setCurrentExerciseIndex,
  showCongratulation,
  setShowCongratulation,
  showWorkoutMode,
  setShowWorkoutMode,
  setPreSelectedExercise,
  setIsExerciseLogModalOpen,
  setIsFitnessOnboardingOpen,
  setEditingTask,
  setIsTaskModalOpen,
  setIsNotifModalOpen,
  setIsDocsModalOpen,
  setIsAuthModalOpen,
  setBreakdownTaskTitle,
  setBreakdownTaskDesc,
  setIsTaskBreakdownOpen,
  setUserProfile,
  setCategories,
  setUserEmail,
  houseSummary,
  houseList,
  onAddShoppingItems,
}: AppWorkspaceProps) {
  const {
    searchQuery, setSearchQuery,
    statusFilter, setStatusFilter,
    priorityFilter, setPriorityFilter,
    categoryFilter, setCategoryFilter,
    sortBy, setSortBy,
    sortOrder, setSortOrder,
    bulkMode,
    selectedTasks,
    groupBy, setGroupBy,
    showShortcuts, setShowShortcuts,
    filteredTasks,
    groupedTasks,
    categoriesMap,
    pendingCount,
    overdueCount,
    todayCount,
    houseTaskCount,
  } = taskFilters;

  const {
    handleToggleComplete,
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
    handleUseTemplate,
    handleApplyWeeklyPlan,
  } = taskActions;

  const {
    mealEntries,
    nutritionTarget,
    weekPlan,
    setNutritionTarget,
    setWeekPlan,
    addMealEntry,
    deleteMealEntry,
  } = nutrition;

  const { isOnline, handleTriggerTestEmail } = notifications;

  return (
    <>
      {/* HOME VIEW - New Fitness App Design */}
      {currentView === 'home' && !showWorkoutDetail && !showTrainerProfile && (
        <div className="space-y-5">
          <HomeScreen
            theme={theme}
            userName={currentUser?.displayName || 'there'}
            tasks={tasks}
            fitnessEntries={fitnessEntries}
            totalWorkoutsLogged={fitnessEntries.length}
            userProfile={userProfile}
            houseSummary={houseSummary}
            onSelectWorkout={(id) => {
              setSelectedWorkoutId(id);
              setShowWorkoutDetail(true);
            }}
            onNavigateToView={(view, filter) => {
              setCurrentView(view as ViewMode);
              if (filter) setStatusFilter(filter);
            }}
            onNewTask={() => {
              setEditingTask(null);
              setIsTaskModalOpen(true);
            }}
            onLogWorkout={() => setShowWorkoutMode(true)}
            onApplyWeeklyPlan={handleApplyWeeklyPlan}
          />
        </div>
      )}

      {/* HOUSE VIEW (legacy `#/house` hash) — Kuća je iz 2.0 u.TasksView kao sub-tab;
         ovde ostaje samo kao sigurnosni fallback za stare linkove. */}
      {currentView === 'house' && !showWorkoutDetail && !showTrainerProfile && (
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          <TasksView
            theme={theme}
            isLight={isLight}
            currentUser={currentUser}
            tasks={tasks}
            categories={categories}
            categoriesMap={categoriesMap}
            filteredTasks={filteredTasks}
            groupedTasks={groupedTasks}
            pendingCount={pendingCount}
            todayCount={todayCount}
            overdueCount={overdueCount}
            subView="house"
            setSubView={setTaskSubView}
            isStatsOpen={isStatsOpen}
            setIsStatsOpen={setIsStatsOpen}
            isTemplatesOpen={isTemplatesOpen}
            setIsTemplatesOpen={setIsTemplatesOpen}
            filters={{
              searchQuery, setSearchQuery,
              statusFilter, setStatusFilter,
              priorityFilter, setPriorityFilter,
              categoryFilter, setCategoryFilter,
              sortBy, setSortBy,
              sortOrder, setSortOrder,
              groupBy, setGroupBy,
            }}
            bulkMode={bulkMode}
            selectedTasks={selectedTasks}
            showShortcuts={showShortcuts}
            setShowShortcuts={setShowShortcuts}
            actions={{
              onQuickAdd: handleQuickAdd,
              onToggleComplete: handleToggleComplete,
              onDeleteTask: handleDeleteTask,
              onDuplicateTask: handleDuplicateTask,
              onChangePriority: handleChangePriority,
              onToggleSubtask: handleToggleSubtask,
              onToggleImportant: handleToggleImportant,
              onSelectTask: handleSelectTask,
              onToggleBulkMode: handleToggleBulkMode,
              onSelectAll: handleSelectAll,
              onBulkComplete: handleBulkComplete,
              onBulkChangePriority: handleBulkChangePriority,
              onBulkDelete: handleBulkDelete,
              onClearCompleted: handleClearCompleted,
              onMoveTask: handleMoveTask,
              onMoveQuadrant: handleMoveQuadrant,
              onUseTemplate: handleUseTemplate,
              onTriggerEmailReminder: (task) => { handleTriggerTestEmail(task, userEmail); setIsNotifModalOpen(true); },
              onAIBreakdown: (task) => { setEditingTask(task); setBreakdownTaskTitle(task.title); setBreakdownTaskDesc(task.description || ''); setIsTaskBreakdownOpen(true); },
              onEditTask: (task) => { setEditingTask(task); setIsTaskModalOpen(true); },
              onNewTask: () => { setEditingTask(null); setIsTaskModalOpen(true); },
              onOpenAuthModal: () => setIsAuthModalOpen(true),
            }}
            userGroups={userGroups}
            selectedGroup={selectedGroup}
            setSelectedGroup={setSelectedGroup}
            showHouseTasks={userProfile.showHouseTasksInList !== false}
            onToggleHouseTasks={() => setUserProfile(prev => ({ ...prev, showHouseTasksInList: prev.showHouseTasksInList === false }))}
            houseTaskCount={houseTaskCount}
            workouts={fitnessEntries}
            onHouseNotify={(title, message) =>
              notifications.triggerAppNotification({
                type: 'house',
                title,
                message,
                actionLabel: 'Otvori kuću',
                actionType: 'open_house',
              })
            }
          />
        </Suspense>
      )}

      {/* STUDY VIEW - Učenje i fokus: predmeti, sesije, Pomodoro, ciljevi */}
      {currentView === 'study' && !showWorkoutDetail && !showTrainerProfile && (
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          <StudyView theme={theme} userId={currentUser?.uid ?? null} />
        </Suspense>
      )}

      {/* BROWSE VIEW - Workout/Trainer Cards */}
      {currentView === 'browse' && !showWorkoutDetail && !showTrainerProfile && (
        <BrowseScreen
          theme={theme}
          onSelectWorkout={(id) => {
            setSelectedWorkoutId(id);
            setShowWorkoutDetail(true);
          }}
          onSelectTrainer={(id) => {
            setSelectedTrainerId(id);
            setShowTrainerProfile(true);
          }}
        />
      )}

      {/* WORKOUT DETAIL VIEW */}
      {showWorkoutDetail && selectedWorkoutId && (
        <WorkoutDetail
          theme={theme}
          workoutId={selectedWorkoutId}
          onBack={() => {
            setShowWorkoutDetail(false);
            setSelectedWorkoutId(null);
          }}
          onStartWorkout={() => {
            setShowWorkoutDetail(false);
            setSelectedWorkoutId(null);
            setShowWorkoutMode(true);
          }}
          onSelectTrainer={(id) => {
            setSelectedTrainerId(id);
            setShowTrainerProfile(true);
          }}
        />
      )}

      {/* TRAINER PROFILE VIEW */}
      {showTrainerProfile && selectedTrainerId && (
        <TrainerProfile
          theme={theme}
          trainerId={selectedTrainerId}
          onBack={() => {
            setShowTrainerProfile(false);
            setSelectedTrainerId(null);
          }}
        />
      )}

      {/* TASKS VIEW - List + Kanban + Calendar + Matrix + Groups */}
      {currentView === 'tasks' && !showWorkoutDetail && !showTrainerProfile && (
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          <TasksView
            theme={theme}
            isLight={isLight}
            currentUser={currentUser}
            tasks={tasks}
            categories={categories}
            categoriesMap={categoriesMap}
            filteredTasks={filteredTasks}
            groupedTasks={groupedTasks}
            pendingCount={pendingCount}
            todayCount={todayCount}
            overdueCount={overdueCount}
            subView={taskSubView}
            setSubView={setTaskSubView}
            isStatsOpen={isStatsOpen}
            setIsStatsOpen={setIsStatsOpen}
            isTemplatesOpen={isTemplatesOpen}
            setIsTemplatesOpen={setIsTemplatesOpen}
            filters={{
              searchQuery, setSearchQuery,
              statusFilter, setStatusFilter,
              priorityFilter, setPriorityFilter,
              categoryFilter, setCategoryFilter,
              sortBy, setSortBy,
              sortOrder, setSortOrder,
              groupBy, setGroupBy,
            }}
            bulkMode={bulkMode}
            selectedTasks={selectedTasks}
            showShortcuts={showShortcuts}
            setShowShortcuts={setShowShortcuts}
            actions={{
              onQuickAdd: handleQuickAdd,
              onToggleComplete: handleToggleComplete,
              onDeleteTask: handleDeleteTask,
              onDuplicateTask: handleDuplicateTask,
              onChangePriority: handleChangePriority,
              onToggleSubtask: handleToggleSubtask,
              onToggleImportant: handleToggleImportant,
              onSelectTask: handleSelectTask,
              onToggleBulkMode: handleToggleBulkMode,
              onSelectAll: handleSelectAll,
              onBulkComplete: handleBulkComplete,
              onBulkChangePriority: handleBulkChangePriority,
              onBulkDelete: handleBulkDelete,
              onClearCompleted: handleClearCompleted,
              onMoveTask: handleMoveTask,
              onMoveQuadrant: handleMoveQuadrant,
              onUseTemplate: handleUseTemplate,
              onTriggerEmailReminder: (task) => { handleTriggerTestEmail(task, userEmail); setIsNotifModalOpen(true); },
              onAIBreakdown: (task) => { setEditingTask(task); setBreakdownTaskTitle(task.title); setBreakdownTaskDesc(task.description || ''); setIsTaskBreakdownOpen(true); },
              onEditTask: (task) => { setEditingTask(task); setIsTaskModalOpen(true); },
              onNewTask: () => { setEditingTask(null); setIsTaskModalOpen(true); },
              onOpenAuthModal: () => setIsAuthModalOpen(true),
            }}
            userGroups={userGroups}
            selectedGroup={selectedGroup}
            setSelectedGroup={setSelectedGroup}
            showHouseTasks={userProfile.showHouseTasksInList !== false}
            onToggleHouseTasks={() => setUserProfile(prev => ({ ...prev, showHouseTasksInList: prev.showHouseTasksInList === false }))}
            houseTaskCount={houseTaskCount}
            workouts={fitnessEntries}
            onHouseNotify={(title, message) =>
              notifications.triggerAppNotification({
                type: 'house',
                title,
                message,
                actionLabel: 'Otvori kuću',
                actionType: 'open_house',
              })
            }
          />
        </Suspense>
      )}

      {/* FITNESS VIEW - Dashboard + Trainer + Nutrition */}
      {currentView === 'fitness' && (
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          <FitnessView
            theme={theme}
            isLight={isLight}
            userProfile={userProfile}
            fitnessEntries={fitnessEntries}
            mealEntries={mealEntries}
            nutritionTarget={nutritionTarget}
            weekPlan={weekPlan}
            shoppingList={houseList}
            houseSummary={houseSummary}
            tasks={tasks}
            subView={fitnessSubView}
            setSubView={setFitnessSubView}
            onOpenLogModal={() => setIsExerciseLogModalOpen(true)}
            onPreselectExercise={setPreSelectedExercise}
            onDeleteEntry={fitness.handleDeleteFitnessEntry}
            onSelectExercise={fitness.handleSelectExercise}
            onOpenOnboarding={() => setIsFitnessOnboardingOpen(true)}
            onAddMealEntry={addMealEntry}
            onDeleteMealEntry={deleteMealEntry}
            onUpdateTarget={setNutritionTarget}
            onUpdateWeekPlan={setWeekPlan}
            onAddShoppingItems={onAddShoppingItems}
          />
        </Suspense>
      )}

      {/* MEAL VIEW (legacy #/meal ruta) */}
      {currentView === 'meal' && !showWorkoutDetail && !showTrainerProfile && (
        <Suspense fallback={null}>
          <NutritionView
            theme={theme}
            isLight={isLight}
            entries={mealEntries}
            dailyTarget={nutritionTarget}
            weekPlan={weekPlan}
            shoppingList={houseList}
            onAddEntry={addMealEntry}
            onDeleteEntry={deleteMealEntry}
            onUpdateTarget={setNutritionTarget}
            onUpdateWeekPlan={setWeekPlan}
            onAddShoppingItems={onAddShoppingItems}
          />
        </Suspense>
      )}

      {/* REWARDS VIEW */}
      {currentView === 'rewards' && !showWorkoutDetail && !showTrainerProfile && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h1 className={`text-2xl font-bold ${isLight ? 'text-[#1a1a1a]' : 'text-white'}`}>
              Rewards
            </h1>
          </div>
          <Suspense fallback={null}>
            <Leaderboard
              theme={theme}
              userProfile={userProfile}
              houseSummary={houseSummary}
            />
          </Suspense>
        </div>
      )}

      {/* SETTINGS VIEW */}
      {currentView === 'settings' && (
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          <div className="space-y-4">
            {/* Sync Status Panel */}
            <SyncStatus
              theme={theme}
              currentUser={currentUser}
              tasks={tasks}
              fitnessEntries={fitnessEntries}
              categories={categories}
              userProfile={userProfile}
              canSync={!!canSyncToFirestore}
              lastSyncTime={lastSyncTime}
              isLight={isLight}
              pendingQueueCount={pendingQueueCount}
            />
            <Settings
              theme={theme}
              onToggleTheme={settings.toggleTheme}
              userProfile={userProfile}
              onProfileUpdate={(updates) => setUserProfile(prev => ({ ...prev, ...updates }))}
              currentUser={currentUser}
              onOpenAuth={() => setIsAuthModalOpen(true)}
              onSignOut={settings.handleLogout}
              categories={categories}
              onCategoriesChange={setCategories}
              userEmail={userEmail}
              onUserEmailChange={setUserEmail}
              isOnline={isOnline}
              lastSyncTime={lastSyncTime}
              onOpenDocs={() => setIsDocsModalOpen(true)}
              onExportData={settings.handleExportData}
              onExportTasksPDF={settings.handleExportTasksPDF}
              onExportFitnessPDF={settings.handleExportFitnessPDF}
              onSyncToCalendar={settings.handleSyncToCalendar}
              calendarSyncing={settings.calendarSyncing}
              onImportData={settings.handleImportData}
              onClearData={settings.handleClearData}
              onDeleteAccount={settings.handleDeleteAccount}
            />
          </div>
        </Suspense>
      )}

      {/* GET READY OVERLAY */}
      {showGetReady && (
        <GetReadyScreen theme={theme} />
      )}

      {/* EXERCISE IN PROGRESS OVERLAY */}
      {showExerciseInProgress && (
        <ExerciseInProgress
          theme={theme}
          exerciseName="Explosive neg. Push Ups"
          exerciseNumber={currentExerciseIndex + 1}
          totalExercises={3}
          onPrevious={() => {
            if (currentExerciseIndex > 0) {
              setCurrentExerciseIndex(prev => prev - 1);
            }
          }}
          onNext={() => {
            if (currentExerciseIndex < 2) {
              setCurrentExerciseIndex(prev => prev + 1);
            } else {
              setShowExerciseInProgress(false);
              setShowCongratulation(true);
            }
          }}
          onBack={() => {
            setShowExerciseInProgress(false);
          }}
        />
      )}

      {/* CONGRATULATION OVERLAY */}
      {showCongratulation && (
        <CongratulationScreen
          theme={theme}
          onClose={() => {
            setShowCongratulation(false);
          }}
        />
      )}

      {/* WORKOUT MODE - Immersive Full-Screen Experience */}
      {showWorkoutMode && (
        <WorkoutMode
          theme={theme}
          defaultWeightUnit={userProfile.weightUnit}
          onSaveEntry={fitness.handleSaveFitnessEntry}
          onClose={() => setShowWorkoutMode(false)}
        />
      )}
    </>
  );
}
