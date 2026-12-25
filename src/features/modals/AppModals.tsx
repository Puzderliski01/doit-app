/**
 * DoIT — Features/Modals (view)
 *
 * Svi modal dijalog slojevi izdvojeni iz App.tsx: TaskFormModal,
 * NotificationCenterModal, DeploymentDocsModal, AuthModal, ExerciseLogModal,
 * FitnessOnboarding i TaskBreakdownModal (+ guest task upload pri login-u i
 * AI breakdown apply logika).
 */
import React, { lazy, Suspense } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { AuthUser, Category, Exercise, FitnessEntry, Task, UserProfile } from '../../types';
import type { User } from 'firebase/auth';
import { saveLocalAuthSession, saveUserTaskToFirestore } from '../../firebase';
import { storage } from '../../utils/storage';
import type { useAppNotifications } from '../notifications/useAppNotifications';
import type { FitnessOnboardingData } from '../fitness/useFitness';

const TaskFormModal = lazy(() => import('../../components/TaskFormModal').then(m => ({ default: m.TaskFormModal })));
const NotificationCenterModal = lazy(() => import('../../components/NotificationCenterModal').then(m => ({ default: m.NotificationCenterModal })));
const DeploymentDocsModal = lazy(() => import('../../components/DeploymentDocsModal').then(m => ({ default: m.DeploymentDocsModal })));
const AuthModal = lazy(() => import('../../components/AuthModal').then(m => ({ default: m.AuthModal })));
const ExerciseLogModal = lazy(() => import('../../components/ExerciseLogModal').then(m => ({ default: m.ExerciseLogModal })));
const FitnessOnboarding = lazy(() => import('../../components/FitnessOnboarding').then(m => ({ default: m.FitnessOnboarding })));
const TaskBreakdownModal = lazy(() => import('../../components/TaskBreakdownModal').then(m => ({ default: m.TaskBreakdownModal })));

export interface AppModalsProps {
  theme: 'dark' | 'light';
  currentUser: AuthUser | User | null;
  setCurrentUser: Dispatch<SetStateAction<AuthUser | User | null>>;
  tasks: Task[];
  setTasks: Dispatch<SetStateAction<Task[]>>;
  categories: Category[];
  setCategories: Dispatch<SetStateAction<Category[]>>;
  userEmail: string;
  setUserEmail: Dispatch<SetStateAction<string>>;
  userProfile: UserProfile;
  notifications: ReturnType<typeof useAppNotifications>;
  editingTask: Task | null;
  setEditingTask: Dispatch<SetStateAction<Task | null>>;
  isTaskModalOpen: boolean;
  setIsTaskModalOpen: Dispatch<SetStateAction<boolean>>;
  isNotifModalOpen: boolean;
  setIsNotifModalOpen: Dispatch<SetStateAction<boolean>>;
  isDocsModalOpen: boolean;
  setIsDocsModalOpen: Dispatch<SetStateAction<boolean>>;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: Dispatch<SetStateAction<boolean>>;
  isExerciseLogModalOpen: boolean;
  setIsExerciseLogModalOpen: Dispatch<SetStateAction<boolean>>;
  preSelectedExercise: Exercise | null;
  setPreSelectedExercise: Dispatch<SetStateAction<Exercise | null>>;
  isFitnessOnboardingOpen: boolean;
  setIsFitnessOnboardingOpen: Dispatch<SetStateAction<boolean>>;
  isTaskBreakdownOpen: boolean;
  setIsTaskBreakdownOpen: Dispatch<SetStateAction<boolean>>;
  breakdownTaskTitle: string;
  breakdownTaskDesc: string;
  onSaveTask: (taskData: Partial<Task>) => void;
  onSaveFitnessEntry: (entry: FitnessEntry) => void;
  onFitnessOnboardingComplete: (data: FitnessOnboardingData) => void;
  onLogout: () => void;
}

export function AppModals({
  theme,
  currentUser,
  setCurrentUser,
  tasks,
  setTasks,
  categories,
  setCategories,
  userEmail,
  setUserEmail,
  userProfile,
  notifications,
  editingTask,
  setEditingTask,
  isTaskModalOpen,
  setIsTaskModalOpen,
  isNotifModalOpen,
  setIsNotifModalOpen,
  isDocsModalOpen,
  setIsDocsModalOpen,
  isAuthModalOpen,
  setIsAuthModalOpen,
  isExerciseLogModalOpen,
  setIsExerciseLogModalOpen,
  preSelectedExercise,
  setPreSelectedExercise,
  isFitnessOnboardingOpen,
  setIsFitnessOnboardingOpen,
  isTaskBreakdownOpen,
  setIsTaskBreakdownOpen,
  breakdownTaskTitle,
  breakdownTaskDesc,
  onSaveTask,
  onSaveFitnessEntry,
  onFitnessOnboardingComplete,
  onLogout,
}: AppModalsProps) {
  return (
    <>
      {/* Task Creation & Editing Modal */}
      <Suspense fallback={null}>
        <TaskFormModal
          isOpen={isTaskModalOpen}
          onClose={() => {
            setIsTaskModalOpen(false);
            setEditingTask(null);
          }}
          onSave={onSaveTask}
          categories={categories}
          onCategoriesChange={setCategories}
          initialTask={editingTask}
          theme={theme}
        />
      </Suspense>

      {/* Notification & Email Dispatch Center Modal */}
      <Suspense fallback={null}>
        <NotificationCenterModal
          isOpen={isNotifModalOpen}
          onClose={() => setIsNotifModalOpen(false)}
          logs={notifications.notificationLogs}
          tasks={tasks}
          appNotifications={notifications.appNotifications}
          userEmail={userEmail}
          onUpdateEmail={setUserEmail}
          onClearLogs={notifications.clearNotificationLogs}
          onClearAppNotifications={notifications.handleClearAllAppNotifications}
          onDeleteNotification={notifications.handleDeleteNotification}
          onMarkAllRead={notifications.handleMarkAllRead}
          onTriggerAppNotification={notifications.triggerAppNotification}
          onSendTestReminder={notifications.handleTriggerTestEmail}
          theme={theme}
        />
      </Suspense>

      {/* Build & Store Deployment Documentation Modal */}
      <Suspense fallback={null}>
        <DeploymentDocsModal
          isOpen={isDocsModalOpen}
          onClose={() => setIsDocsModalOpen(false)}
          theme={theme}
        />
      </Suspense>

      {/* Firebase Authentication Modal (Google / Email Login & Signup) */}
      <Suspense fallback={null}>
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          currentUser={currentUser}
          onLogout={onLogout}
          theme={theme}
          onAuthSuccess={(user) => {
            if ((currentUser as AuthUser)?.isGuest && tasks.length > 0) {
              // Seamlessly upload local guest tasks to the user's new Firestore account
              tasks.forEach((task) => {
                saveUserTaskToFirestore(user.uid, task).catch(console.error);
              });
              storage.saveTasks(tasks, user.uid);
            }
            saveLocalAuthSession(user);
            setCurrentUser(user);
            if (user.email) setUserEmail(user.email);
            setIsAuthModalOpen(false);
          }}
        />
      </Suspense>

      {/* Exercise Log Modal */}
      <Suspense fallback={null}>
        <ExerciseLogModal
          isOpen={isExerciseLogModalOpen}
          onClose={() => {
            setIsExerciseLogModalOpen(false);
            setPreSelectedExercise(null);
          }}
          onSave={onSaveFitnessEntry}
          theme={theme}
          defaultWeightUnit={userProfile.weightUnit}
          preSelectedExercise={preSelectedExercise}
        />
      </Suspense>

      {/* Fitness Onboarding Modal */}
      <Suspense fallback={null}>
        <FitnessOnboarding
          isOpen={isFitnessOnboardingOpen}
          onClose={() => setIsFitnessOnboardingOpen(false)}
          onComplete={onFitnessOnboardingComplete}
          theme={theme}
        />
      </Suspense>

      {/* AI Task Breakdown Modal */}
      <Suspense fallback={null}>
        <TaskBreakdownModal
          isOpen={isTaskBreakdownOpen}
          onClose={() => setIsTaskBreakdownOpen(false)}
          theme={theme}
          taskTitle={breakdownTaskTitle}
          taskDescription={breakdownTaskDesc}
          onApply={(subtasks) => {
            if (editingTask) {
              const updated = subtasks.map((s, i) => ({
                id: `bd-${Date.now()}-${i}`,
                title: s.title,
                completed: false,
              }));
              const newTask = { ...editingTask, subtasks: [...(editingTask.subtasks || []), ...updated] };
              setTasks(prev => prev.map(t => t.id === editingTask.id ? newTask : t));
              if (currentUser?.uid && !(currentUser as AuthUser).isGuest) {
                saveUserTaskToFirestore(currentUser.uid, newTask).catch(console.error);
              }
            }
          }}
        />
      </Suspense>
    </>
  );
}
