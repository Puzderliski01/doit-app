/**
 * DoIT — Features/Fitness (view)
 *
 * Fitness view: pod-tabovi Dashboard · Trainer · Nutrition.
 * Dashboard (FitnessDashboard / onboarding CTA), Trainer (TrainerDashboard), Nutrition
 * (MealPlanView). Sve stanje i akcije dolaze iz `useFitness` (App) — view samo renderuje.
 */
import React, { lazy, Suspense } from 'react';
import { Apple, Dumbbell, Sparkles } from 'lucide-react';
import type { DailyNutritionTarget, Exercise, FitnessEntry, MealEntry, Task, UserProfile } from '../../types';
import { t } from '../../i18n';
import { haptic } from '../../utils/haptics';
import { ALL_EXERCISES } from '../../utils/fitness';
import type { HouseXPSummary } from '../../house/xpBridge';
import type { WeekPlan } from '../../house/shoppingBridge';
import type { ShoppingListItem } from '../../house/types';

const FitnessDashboard = lazy(() => import('../../components/FitnessDashboard').then(m => ({ default: m.FitnessDashboard })));
const TrainerDashboard = lazy(() => import('../../components/TrainerDashboard').then(m => ({ default: m.TrainerDashboard })));
const MealPlanView = lazy(() => import('../../components/MealPlanView').then(m => ({ default: m.MealPlanView })));

export type FitnessSubView = 'dashboard' | 'trainer' | 'nutrition';

export interface FitnessViewProps {
  theme: 'dark' | 'light';
  isLight: boolean;
  userProfile: UserProfile;
  fitnessEntries: FitnessEntry[];
  mealEntries: MealEntry[];
  nutritionTarget: DailyNutritionTarget;
  subView: FitnessSubView;
  setSubView: (view: FitnessSubView) => void;
  /** Otvara ExerciseLogModal (bez preselektovane vežbe). */
  onOpenLogModal: () => void;
  /** Postavlja vežbu za ExerciseLogModal. */
  onPreselectExercise: (exercise: Exercise | null) => void;
  onDeleteEntry: (entryId: string) => void;
  /** Dashboard → klik na vežbu (traži je u ALL_EXERCISES i otvara modal). */
  onSelectExercise: (exerciseId: string) => void;
  onOpenOnboarding: () => void;
  onAddMealEntry: (entry: Omit<MealEntry, 'id' | 'createdAt'>) => void;
  onDeleteMealEntry: (id: string) => void;
  onUpdateTarget: (target: DailyNutritionTarget) => void;
  /** Nedeljni plan ishrane → kućna lista za kupovinu (Faza 2: Ishrana ↔ Lista) */
  weekPlan: WeekPlan;
  onUpdateWeekPlan: (plan: WeekPlan) => void;
  shoppingList: ShoppingListItem[];
  onAddShoppingItems: (names: string[]) => void;
  houseSummary?: HouseXPSummary;
  /** Svi zadaci — ulaze u jedinstvene achievement-e (Faza 2: Jedinstveni achievement-i) */
  tasks?: Task[];
}

export function FitnessView({
  theme,
  isLight,
  userProfile,
  fitnessEntries,
  mealEntries,
  nutritionTarget,
  subView,
  setSubView,
  onOpenLogModal,
  onPreselectExercise,
  onDeleteEntry,
  onSelectExercise,
  onOpenOnboarding,
  onAddMealEntry,
  onDeleteMealEntry,
  onUpdateTarget,
  weekPlan,
  onUpdateWeekPlan,
  shoppingList,
  onAddShoppingItems,
  houseSummary,
  tasks,
}: FitnessViewProps) {
  return (
    <div className="space-y-5">
      {/* Sub-view Tabs */}
      <div className="tab-group">
        {[
          { id: 'dashboard' as const, label: t('fitness.dashboard'), icon: <Dumbbell className="w-3.5 h-3.5" /> },
          { id: 'trainer' as const, label: t('fitness.trainer'), icon: <Sparkles className="w-3.5 h-3.5" /> },
          { id: 'nutrition' as const, label: t('fitness.nutrition'), icon: <Apple className="w-3.5 h-3.5" /> },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => { haptic.lightTap(); setSubView(tab.id); }}
            className={`tab-item ${subView === tab.id ? 'active' : ''}`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Fitness Dashboard */}
      {subView === 'dashboard' && (
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          {!userProfile.onboardingCompleted ? (
            <div className="text-center py-16">
              <p className={`text-sm mb-4 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>Set up your fitness profile to get started</p>
              <button
                onClick={onOpenOnboarding}
                className="px-6 py-3 rounded-xl bg-[#c6a667] text-[#14120e] font-semibold text-sm hover:bg-[#d0b078] active:scale-[0.99] transition-all"
              >
                Start Onboarding
              </button>
            </div>
          ) : (
            <FitnessDashboard
              theme={theme}
              stats={userProfile.fitnessStats}
              userProfile={userProfile}
              entries={fitnessEntries}
              houseSummary={houseSummary}
              tasks={tasks}
              onOpenLogModal={onOpenLogModal}
              onSelectExercise={onSelectExercise}
              onDeleteEntry={onDeleteEntry}
            />
          )}
        </Suspense>
      )}

      {/* Trainer */}
      {subView === 'trainer' && (
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          <TrainerDashboard
            theme={theme}
            userProfile={userProfile}
            fitnessEntries={fitnessEntries}
            onLogExercise={(exerciseId, exerciseName, muscleGroup) => {
              const exercise = ALL_EXERCISES.find(e => e.id === exerciseId);
              if (exercise) {
                onPreselectExercise(exercise);
              } else if (exerciseName) {
                onPreselectExercise({ id: exerciseId, name: exerciseName, muscleGroup, type: 'strength', isCustom: false });
              }
              onOpenLogModal();
            }}
          />
        </Suspense>
      )}

      {/* Nutrition View */}
      {subView === 'nutrition' && (
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          <MealPlanView
            theme={theme}
            entries={mealEntries}
            dailyTarget={nutritionTarget}
            weekPlan={weekPlan}
            shoppingList={shoppingList}
            onAddEntry={onAddMealEntry}
            onDeleteEntry={onDeleteMealEntry}
            onUpdateTarget={onUpdateTarget}
            onUpdateWeekPlan={onUpdateWeekPlan}
            onAddShoppingItems={onAddShoppingItems}
          />
        </Suspense>
      )}
    </div>
  );
}
