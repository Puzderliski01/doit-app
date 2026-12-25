/**
 * DoIT — Features/Fitness (screen navigation)
 *
 * Fitnes sub-screen navigacija: workout detail, trainer profile, workout mode,
 * get-ready / exercise-in-progress / congratulation overlay tokovi i
 * pre-selected vežba. Grupisan state da App/AppShell ne nose 20+ propova.
 */
import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Exercise } from '../../types';

export interface FitnessScreenNav {
  showGetReady: boolean;
  showCongratulation: boolean;
  setShowCongratulation: Dispatch<SetStateAction<boolean>>;
  selectedWorkoutId: string | null;
  setSelectedWorkoutId: Dispatch<SetStateAction<string | null>>;
  showWorkoutDetail: boolean;
  setShowWorkoutDetail: Dispatch<SetStateAction<boolean>>;
  showExerciseInProgress: boolean;
  setShowExerciseInProgress: Dispatch<SetStateAction<boolean>>;
  currentExerciseIndex: number;
  setCurrentExerciseIndex: Dispatch<SetStateAction<number>>;
  selectedTrainerId: string | null;
  setSelectedTrainerId: Dispatch<SetStateAction<string | null>>;
  showTrainerProfile: boolean;
  setShowTrainerProfile: Dispatch<SetStateAction<boolean>>;
  preSelectedExercise: Exercise | null;
  setPreSelectedExercise: Dispatch<SetStateAction<Exercise | null>>;
  showWorkoutMode: boolean;
  setShowWorkoutMode: Dispatch<SetStateAction<boolean>>;
}

export function useFitnessScreenNav(): FitnessScreenNav {
  const [showGetReady] = useState(false);
  const [showCongratulation, setShowCongratulation] = useState(false);
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string | null>(null);
  const [showWorkoutDetail, setShowWorkoutDetail] = useState(false);
  const [showExerciseInProgress, setShowExerciseInProgress] = useState(false);
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0);
  const [selectedTrainerId, setSelectedTrainerId] = useState<string | null>(null);
  const [showTrainerProfile, setShowTrainerProfile] = useState(false);
  const [preSelectedExercise, setPreSelectedExercise] = useState<Exercise | null>(null);
  const [showWorkoutMode, setShowWorkoutMode] = useState(false);

  return {
    showGetReady,
    showCongratulation,
    setShowCongratulation,
    selectedWorkoutId,
    setSelectedWorkoutId,
    showWorkoutDetail,
    setShowWorkoutDetail,
    showExerciseInProgress,
    setShowExerciseInProgress,
    currentExerciseIndex,
    setCurrentExerciseIndex,
    selectedTrainerId,
    setSelectedTrainerId,
    showTrainerProfile,
    setShowTrainerProfile,
    preSelectedExercise,
    setPreSelectedExercise,
    showWorkoutMode,
    setShowWorkoutMode,
  };
}
