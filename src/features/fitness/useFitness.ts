/**
 * DoIT — Features/Fitness (hook)
 *
 * Fitness sloj izdvojen iz App.tsx: upis/brisanje treninga (local + Firestore sync sa
 * pending writes/delete tracking), onboarding (profil), odabir vežbe za ExerciseLogModal.
 * (LifeOS obrazac: service/hook sloj bez view-a.)
 */
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AppNotification, AuthUser, Exercise, FitnessEntry, UserProfile, ViewMode } from '../../types';
import type { User } from 'firebase/auth';
import { ALL_EXERCISES, updateFitnessStats } from '../../utils/fitness';
import { saveFitnessEntryToFirestore, deleteUserFitnessEntryFromFirestore } from '../../firebase';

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
  pendingFitnessWritesRef: MutableRefObject<Map<string, FitnessEntry>>;
  pendingFitnessDeletesRef: MutableRefObject<Set<string>>;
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
  pendingFitnessWritesRef,
  pendingFitnessDeletesRef,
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
    // Sync to Firestore with pending writes tracking
    if (canSyncToFirestore) {
      pendingFitnessWritesRef.current.set(entry.id, entry);
      saveFitnessEntryToFirestore(currentUser!.uid, entry)
        .then(() => { pendingFitnessWritesRef.current.delete(entry.id); })
        .catch((err) => {
          console.error('Failed to save fitness entry to cloud:', err);
          pendingFitnessWritesRef.current.delete(entry.id);
          triggerAppNotification({
            type: 'sync',
            title: '⚠️ Cloud Sync Failed',
            message: 'Workout saved locally but failed to sync. Will retry.',
          });
        });
    }
  };

  const handleDeleteFitnessEntry = (entryId: string) => {
    setFitnessEntries(prev => prev.filter(e => e.id !== entryId));
    if (canSyncToFirestore) {
      pendingFitnessDeletesRef.current.add(entryId);
      deleteUserFitnessEntryFromFirestore(currentUser!.uid, entryId)
        .then(() => { pendingFitnessDeletesRef.current.delete(entryId); })
        .catch(console.error);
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
