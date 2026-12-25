/**
 * DoIT — Features/Nutrition (hook)
 *
 * Nutrition sloj izdvojen iz App.tsx: obroci (mealEntries) + dnevni target
 * (calories/protein/carbs/fat). Perzistencija ide u IndexedDB preko
 * `core/localData` (`doit_meal_entries` / `doit_nutrition_target`), uz
 * automatsku migraciju starih localStorage vrednosti.
 */
import { useEffect, useRef, useState } from 'react';
import type { DailyNutritionTarget, MealEntry } from '../../types';
import { eventBus } from '../../core/eventBus';
import {
  loadMealEntries,
  loadNutritionTarget,
  saveMealEntries,
  saveNutritionTarget,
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
  const hydratedRef = useRef(false);

  const applyLoaded = (meals: MealEntry[], target: DailyNutritionTarget | null) => {
    setMealEntries(meals);
    setNutritionTarget(target ?? DEFAULT_NUTRITION_TARGET);
  };

  useEffect(() => {
    let alive = true;
    const load = () => {
      void Promise.all([loadMealEntries(), loadNutritionTarget()]).then(([meals, target]) => {
        if (!alive) return;
        applyLoaded(meals, target);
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
    setNutritionTarget,
    addMealEntry,
    deleteMealEntry,
  };
}
