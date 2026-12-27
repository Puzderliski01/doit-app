/**
 * DoIT — Features/Nutrition (hook)
 *
 * Nutrition sloj izdvojen iz App.tsx: obroci (mealEntries), dnevni target
 * (calories/protein/carbs/fat) i nedeljni plan ishrane (weekPlan → kućna lista
 * za kupovinu, Faza 2). Perzistencija ide u IndexedDB preko `core/localData`
 * (`doit_meal_entries` / `doit_nutrition_target` / `doit_meal_week_plan`), uz
 * automatsku migraciju starih localStorage vrednosti.
 */
import { useEffect, useRef, useState } from 'react';
import type { DailyNutritionTarget, MealEntry } from '../../types';
import type { WeekPlan } from '../../house/shoppingBridge';
import { normalizeWeekPlan } from '../../house/shoppingBridge';
import { eventBus } from '../../core/eventBus';
import {
  loadMealEntries,
  loadNutritionTarget,
  loadWeekPlan,
  saveMealEntries,
  saveNutritionTarget,
  saveWeekPlan,
} from '../../core/localData';

export const DEFAULT_NUTRITION_TARGET: DailyNutritionTarget = {
  calories: 2000,
  protein: 150,
  carbs: 250,
  fat: 65,
};

export function useNutrition() {
  const [mealEntries, setMealEntries] = useState<MealEntry[]>([]);
  const [nutritionTarget, setNutritionTarget] = useState<DailyNutritionTarget>(DEFAULT_NUTRITION_TARGET);
  const [weekPlan, setWeekPlan] = useState<WeekPlan>({});
  const hydratedRef = useRef(false);

  const applyLoaded = (meals: MealEntry[], target: DailyNutritionTarget | null, plan: WeekPlan | null) => {
    setMealEntries(meals);
    setNutritionTarget(target ?? DEFAULT_NUTRITION_TARGET);
    setWeekPlan(normalizeWeekPlan(plan ?? {}));
  };

  useEffect(() => {
    let alive = true;
    const load = () => {
      void Promise.all([loadMealEntries(), loadNutritionTarget(), loadWeekPlan()]).then(([meals, target, plan]) => {
        if (!alive) return;
        applyLoaded(meals, target, plan);
        hydratedRef.current = true;
      });
    };
    load();
    // Backup restore / clear data menjaju IDB ispod nas — osveži stanje.
    const offRestored = eventBus.on('backup:restored', load);
    const offCleared = eventBus.on('data:cleared', load);
    return () => {
      alive = false;
      offRestored();
      offCleared();
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveMealEntries(mealEntries);
  }, [mealEntries]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveNutritionTarget(nutritionTarget);
  }, [nutritionTarget]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveWeekPlan(weekPlan);
  }, [weekPlan]);

  const addMealEntry = (entry: Omit<MealEntry, 'id' | 'createdAt'>) => {
    setMealEntries(prev => [...prev, {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
    }]);
  };

  const deleteMealEntry = (id: string) => {
    setMealEntries(prev => prev.filter(e => e.id !== id));
  };

  return {
    mealEntries,
    nutritionTarget,
    weekPlan,
    setNutritionTarget,
    setWeekPlan,
    addMealEntry,
    deleteMealEntry,
  };
}
