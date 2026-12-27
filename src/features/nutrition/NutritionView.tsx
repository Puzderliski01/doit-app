/**
 * DoIT — Features/Nutrition (view)
 *
 * Nutrition view (legacy `meal` ruta): Meal Plan sa unosom obroka, dnevnim targetom
 * i nedeljnim planom (→ kućna lista za kupovinu). Pravi nutrition tab živi u
 * FitnessView (Fitness → Nutrition); ovaj view pokriva `#/meal` rutu i deli isti
 * `useNutrition` sloj.
 */
import React, { lazy, Suspense } from 'react';
import type { DailyNutritionTarget, MealEntry } from '../../types';
import type { WeekPlan } from '../../house/shoppingBridge';
import type { ShoppingListItem } from '../../house/types';

const MealPlanView = lazy(() => import('../../components/MealPlanView').then(m => ({ default: m.MealPlanView })));

export interface NutritionViewProps {
  theme: 'dark' | 'light';
  isLight: boolean;
  entries: MealEntry[];
  dailyTarget: DailyNutritionTarget;
  weekPlan: WeekPlan;
  shoppingList: ShoppingListItem[];
  onAddEntry: (entry: Omit<MealEntry, 'id' | 'createdAt'>) => void;
  onDeleteEntry: (id: string) => void;
  onUpdateTarget: (target: DailyNutritionTarget) => void;
  /** Nedeljni plan ishrane (Faza 2: Ishrana ↔ Lista) */
  onUpdateWeekPlan: (plan: WeekPlan) => void;
  /** Dodaje stavke u kućnu listu za kupovinu */
  onAddShoppingItems: (names: string[]) => void;
}

export function NutritionView({
  theme,
  isLight,
  entries,
  dailyTarget,
  weekPlan,
  shoppingList,
  onAddEntry,
  onDeleteEntry,
  onUpdateTarget,
  onUpdateWeekPlan,
  onAddShoppingItems,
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
          weekPlan={weekPlan}
          shoppingList={shoppingList}
          onAddEntry={onAddEntry}
          onDeleteEntry={onDeleteEntry}
          onUpdateTarget={onUpdateTarget}
          onUpdateWeekPlan={onUpdateWeekPlan}
          onAddShoppingItems={onAddShoppingItems}
        />
      </Suspense>
    </div>
  );
}
