/**
 * DoIT — Features/Fitness (hook)
 *
 * Fitness sloj izdvojen iz App.tsx: upis/brisanje treninga (local + Firestore sync sa
 * pending writes/delete tracking), onboarding (profil), odabir vežbe za ExerciseLogModal.
 * (LifeOS obrazac: service/hook sloj bez view-a.)
 */
import type { Dispatch, SetStateAction } from 'react';
import type { AppNotification, AuthUser, Exercise, FitnessEntry, UserProfile, ViewMode } from '../../types';
import type { User } from 'firebase/auth';
import { ALL_EXERCISES, updateFitnessStats } from '../../utils/fitness';
import type { OfflineQueueController } from '../sync/useOfflineQueue';

type NotificationInput = Omit<AppNotification, 'id' | 'timestamp' | 'read'>;

export interface FitnessOnboardingData {
  fitnessMode: boolean;
  weightUnit: 'kg' | 'lbs';
  bodyWeight?: number;
  heightCm?: number;
  goals?: ('lose_weight' | 'gain_muscle' | 'maintain' | 'strength' | 'endurance')[];
  experienceLevel?: 'beginner' | 'intermediate' | 'advanced';
}

export interface UseFitnessOptions {
  currentUser: AuthUser | User | null;
  /** Samo pravi Firebase korisnik (ne gost / lokalni). */
  canSyncToFirestore: boolean;
  setFitnessEntries: Dispatch<SetStateAction<FitnessEntry[]>>;
  setUserProfile: Dispatch<SetStateAction<UserProfile>>;
  /** Offline-first red za Firestore upise (pending refs + retry). */
  offlineQueue: OfflineQueueController;
  triggerAppNotification: (notif: NotificationInput) => void;
  setCurrentView: (view: ViewMode) => void;
  setIsFitnessOnboardingOpen: (open: boolean) => void;
  setPreSelectedExercise: (exercise: Exercise | null) => void;
  setIsExerciseLogModalOpen: (open: boolean) => void;
}

export function useFitness({
  currentUser,
  canSyncToFirestore,
  setFitnessEntries,
  setUserProfile,
  offlineQueue,
  triggerAppNotification,
  setCurrentView,
  setIsFitnessOnboardingOpen,
  setPreSelectedExercise,
  setIsExerciseLogModalOpen,
}: UseFitnessOptions) {
  const handleSaveFitnessEntry = (entry: FitnessEntry) => {
    setFitnessEntries(prev => [entry, ...prev]);
    setUserProfile(prev => ({
      ...prev,
      fitnessStats: updateFitnessStats(prev.fitnessStats, entry),
    }));
    triggerAppNotification({
      type: 'achievement',
      title: '🏋️ Workout Logged!',
      message: `${entry.exerciseName}: ${entry.sets.filter(s => s.completed).length} sets, ${entry.totalVolume} ${entry.sets[0]?.weightUnit || 'kg'}`,
    });
    // Sync to Firestore through the offline queue (pending overlay + retry)
    if (canSyncToFirestore) {
      offlineQueue.saveFitness(currentUser!.uid, entry);
    }
  };

  const handleDeleteFitnessEntry = (entryId: string) => {
    setFitnessEntries(prev => prev.filter(e => e.id !== entryId));
    if (canSyncToFirestore) {
      offlineQueue.deleteFitness(currentUser!.uid, entryId);
    }
  };

  const handleFitnessOnboardingComplete = (data: FitnessOnboardingData) => {
    setUserProfile(prev => ({
      ...prev,
      ...data,
      onboardingCompleted: true,
    }));
    setIsFitnessOnboardingOpen(false);
    if (data.fitnessMode) {
      setCurrentView('fitness');
    }
  };

  const handleSelectExercise = (exerciseId: string) => {
    const exercise = ALL_EXERCISES.find(e => e.id === exerciseId);
    if (exercise) {
      setPreSelectedExercise(exercise);
    }
    setIsExerciseLogModalOpen(true);
  };

  return {
    handleSaveFitnessEntry,
    handleDeleteFitnessEntry,
    handleFitnessOnboardingComplete,
    handleSelectExercise,
  };
}
