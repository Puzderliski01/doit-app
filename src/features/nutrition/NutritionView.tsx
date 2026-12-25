/**
 * DoIT — Features/Nutrition (view)
 *
 * Nutrition view (legacy `meal` ruta): Meal Plan sa unosom obroka i dnevnim targetom.
 * Pravi nutrition tab živi u FitnessView (Fitness → Nutrition); ovaj view pokriva
 * `#/meal` rutu i deli isti `useNutrition` sloj.
 */
import React, { lazy, Suspense } from 'react';
import type { DailyNutritionTarget, MealEntry } from '../../types';

const MealPlanView = lazy(() => import('../../components/MealPlanView').then(m => ({ default: m.MealPlanView })));

export interface NutritionViewProps {
  theme: 'dark' | 'light';
  isLight: boolean;
  entries: MealEntry[];
  dailyTarget: DailyNutritionTarget;
  onAddEntry: (entry: Omit<MealEntry, 'id' | 'createdAt'>) => void;
  onDeleteEntry: (id: string) => void;
  onUpdateTarget: (target: DailyNutritionTarget) => void;
}

export function NutritionView({
  theme,
  isLight,
  entries,
  dailyTarget,
  onAddEntry,
  onDeleteEntry,
  onUpdateTarget,
}: NutritionViewProps) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className={`text-2xl font-bold ${isLight ? 'text-[#1a1a1a]' : 'text-white'}`}>
          Meal Plan
        </h1>
      </div>
      <Suspense fallback={null}>
        <MealPlanView
          theme={theme}
          entries={entries}
          dailyTarget={dailyTarget}
          onAddEntry={onAddEntry}
          onDeleteEntry={onDeleteEntry}
          onUpdateTarget={onUpdateTarget}
        />
      </Suspense>
    </div>
  );
}
