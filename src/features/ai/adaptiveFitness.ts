/**
 * DoIT — Faza 4 / 4: Adaptivni fitnes plan (čista logika, bez React-a).
 *
 * Ne pravi generički šablon: polazi od postojećeg `generateWeeklyPlan` i
 * prilagođava ga stvarnim podacima —
 *  - slabe tačke (high) dobijaju +1 seriju,
 *  - skok volumena > 30% → deload nedelja (−1 serija),
 *  - težine iz poslednjih zapisa → predlog progresije +2.5 kg / +5 lbs
 *    kada su sve serije završene, ili zadržavanje težine ako nisu,
 *  - oporavak mišića ulazi u razloge.
 */
import type {
  FitnessEntry,
  FitnessStats,
  MuscleGroup,
  PlannedExercise,
  SplitType,
  TrainingDays,
  TrainingGoal,
  UserProfile,
  WeeklyPlan,
} from '../../types';
import { detectWeakPoints, generateWeeklyPlan, getRecoveryStatus } from '../../utils/trainer';

export interface ProgressionSuggestion {
  exerciseId: string;
  exerciseName: string;
  weight: number;
  weightUnit: 'kg' | 'lbs';
  action: 'increase' | 'maintain';
  reason: string;
}

export interface AdaptiveFitnessInput {
  stats: FitnessStats;
  entries?: FitnessEntry[];
  goals?: UserProfile['goals'];
  experienceLevel?: string;
  goal?: TrainingGoal;
  splitType?: SplitType;
  trainingDays?: TrainingDays;
  now?: Date;
}

export interface AdaptiveFitnessResult {
  plan: WeeklyPlan;
  summary: string;
  reasons: string[];
  weakMuscles: MuscleGroup[];
  deload: boolean;
  progression: ProgressionSuggestion[];
  goal: TrainingGoal;
  splitType: SplitType;
  trainingDays: TrainingDays;
}

export const MUSCLE_LABELS_SR: Record<MuscleGroup, string> = {
  chest: 'grudi',
  back: 'leđa',
  shoulders: 'ramena',
  biceps: 'biceps',
  triceps: 'triceps',
  legs: 'noge',
  glutes: 'gluteusi',
  core: 'jezgro',
  cardio: 'kardio',
  full_body: 'celo telo',
};

export const GOAL_LABELS_SR: Record<TrainingGoal, string> = {
  strength: 'snaga',
  hypertrophy: 'hipertrofija',
  endurance: 'izdržljivost',
  fat_loss: 'mršavljenje',
  general_fitness: 'opšta kondicija',
};

function pluralSr(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** Mapira ciljeve iz profila na cilj treninga. */
export function goalFromProfileGoals(goals?: UserProfile['goals']): TrainingGoal {
  const first = goals?.[0];
  switch (first) {
    case 'lose_weight':
      return 'fat_loss';
    case 'gain_muscle':
      return 'hypertrophy';
    case 'strength':
      return 'strength';
    case 'endurance':
      return 'endurance';
    case 'maintain':
      return 'general_fitness';
    default:
      return 'hypertrophy';
  }
}

function weightStep(unit: 'kg' | 'lbs'): number {
  return unit === 'lbs' ? 5 : 2.5;
}

function roundWeight(weight: number): number {
  return Math.round(weight * 100) / 100;
}

function entryTime(e: FitnessEntry): number {
  const raw = e.createdAt || e.date;
  const t = new Date(raw).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Za svaku vežbu iz poslednjih zapisa: ako su sve serije poslednjeg treninga
 * završene → predlog +1 step (2.5 kg / 5 lbs), inače zadrži istu težinu.
 */
export function suggestWeightProgression(entries: FitnessEntry[]): ProgressionSuggestion[] {
  const latest = new Map<string, FitnessEntry>();
  for (const e of entries) {
    if (!e.sets || e.sets.length === 0) continue;
    if (!e.sets.some((s) => s.weight > 0)) continue;
    const prev = latest.get(e.exerciseId);
    if (!prev || entryTime(e) > entryTime(prev)) latest.set(e.exerciseId, e);
  }

  const out: ProgressionSuggestion[] = [];
  for (const e of latest.values()) {
    const maxWeight = Math.max(...e.sets.map((s) => s.weight));
    if (!(maxWeight > 0)) continue;
    const unit = e.weightUnit;
    const step = weightStep(unit);
    const allCompleted = e.sets.every((s) => s.completed);
    if (allCompleted) {
      const target = Math.max(roundWeight(maxWeight * 1.025), roundWeight(maxWeight + step));
      const rounded = roundWeight(Math.max(Math.round(target / step) * step, maxWeight + step));
      out.push({
        exerciseId: e.exerciseId,
        exerciseName: e.exerciseName,
        weight: rounded,
        weightUnit: unit,
        action: 'increase',
        reason: `sve serije završene — predlog +${roundWeight(rounded - maxWeight)} ${unit}`,
      });
    } else {
      out.push({
        exerciseId: e.exerciseId,
        exerciseName: e.exerciseName,
        weight: maxWeight,
        weightUnit: unit,
        action: 'maintain',
        reason: 'nisu sve serije završene — zadrži težinu',
      });
    }
  }

  return out.sort((a, b) => a.exerciseName.localeCompare(b.exerciseName));
}

function defaultTrainingDays(stats: FitnessStats): TrainingDays {
  return stats.totalWorkouts >= 12 ? 4 : 3;
}

function isDeloadWeek(stats: FitnessStats): boolean {
  if (stats.totalWorkouts <= 10) return false;
  const recent = stats.weeklyVolume.slice(-2);
  return recent.length === 2 && recent[1].volume > recent[0].volume * 1.3;
}

function estimateWorkoutMinutes(exercises: PlannedExercise[]): number {
  return Math.round(
    exercises.reduce((sum, ex) => sum + (ex.sets * 1.5 + (ex.restSeconds / 60) * (ex.sets - 1)), 0) + 10,
  );
}

/** Gradi adaptivni nedeljni plan iz statistike, zapisa i ciljeva profila. */
export function buildAdaptiveFitnessPlan(input: AdaptiveFitnessInput): AdaptiveFitnessResult {
  const now = input.now ?? new Date();
  const entries = input.entries ?? [];
  const stats = input.stats;
  const goal = input.goal ?? goalFromProfileGoals(input.goals);
  const splitType = input.splitType ?? 'push_pull_legs';
  const trainingDays = input.trainingDays ?? defaultTrainingDays(stats);
  const experience = input.experienceLevel || 'beginner';

  const weakPoints = detectWeakPoints(stats);
  const recovery = getRecoveryStatus(stats, now.toISOString());
  const base = generateWeeklyPlan(goal, splitType, trainingDays, experience, weakPoints, recovery, stats);

  const deload = isDeloadWeek(stats);
  const highWeak = weakPoints.filter((w) => w.priority === 'high').map((w) => w.muscleGroup);
  const highWeakSet = new Set<MuscleGroup>(highWeak);
  const progression = suggestWeightProgression(entries);
  const progressionById = new Map(progression.map((p) => [p.exerciseId, p]));

  const workouts = base.workouts.map((workout) => {
    const exercises: PlannedExercise[] = workout.exercises.map((ex) => {
      let sets = ex.sets;
      const notes: string[] = [];
      if (ex.notes) notes.push(ex.notes);

      if (deload) {
        sets = Math.max(2, sets - 1);
        notes.push('Deload week — lighter volume');
      } else if (highWeakSet.has(ex.muscleGroup)) {
        sets = Math.min(6, sets + 1);
        notes.push('Weak point priority (+1 set)');
      }

      const prog = progressionById.get(ex.exerciseId);
      let weight = ex.weight;
      let weightUnit = ex.weightUnit;
      if (prog) {
        weight = prog.weight;
        weightUnit = prog.weightUnit;
        if (prog.action === 'increase') {
          notes.push(`Progression: ${prog.weight} ${prog.weightUnit}`);
        }
      }

      return {
        ...ex,
        sets,
        weight,
        weightUnit,
        notes: notes.length > 0 ? [...new Set(notes)].join(' · ') : undefined,
      };
    });

    return {
      ...workout,
      exercises,
      targetMuscles: [...new Set(exercises.map((e) => e.muscleGroup))],
      estimatedMinutes: estimateWorkoutMinutes(exercises),
      completed: false,
    };
  });

  const plan: WeeklyPlan = {
    ...base,
    name: `Adaptivni plan · ${GOAL_LABELS_SR[goal]}`,
    createdAt: now.toISOString(),
    workouts,
  };

  const reasons: string[] = [];
  if (highWeak.length > 0) {
    reasons.push(
      `Fokus na slabe tačke (+1 serija): ${highWeak.map((m) => MUSCLE_LABELS_SR[m]).join(', ')}.`,
    );
  }
  if (deload) {
    reasons.push('Volumen je porastao više od 30% — deload nedelja (−1 serija po vežbi).');
  }
  const increases = progression.filter((p) => p.action === 'increase');
  if (increases.length > 0) {
    reasons.push(
      `Predložena progresija težine za ${increases.length} ${pluralSr(increases.length, 'vežbu', 'vežbe', 'vežbi')} (sve serije završene).`,
    );
  }
  const recovered = recovery.filter(
    (r) => r.muscleGroup !== 'cardio' && r.muscleGroup !== 'full_body' && r.isRecovered,
  );
  const notRecovered = recovery.filter(
    (r) => r.muscleGroup !== 'cardio' && r.muscleGroup !== 'full_body' && !r.isRecovered,
  );
  if (notRecovered.length > 0) {
    reasons.push(
      `Još na oporavku: ${notRecovered.map((r) => MUSCLE_LABELS_SR[r.muscleGroup]).join(', ')}.`,
    );
  } else {
    reasons.push(`Sve grupe mišića spremne za trening (${recovered.length}).`);
  }

  const focusText =
    highWeak.length > 0 ? highWeak.map((m) => MUSCLE_LABELS_SR[m]).join(', ') : 'balans';
  const summary =
    `Adaptivni plan: ${trainingDays} dana nedeljno · ${GOAL_LABELS_SR[goal]} · fokus: ${focusText}` +
    `${deload ? ' · deload' : ''}` +
    `${increases.length > 0 ? ` · ${increases.length} ${pluralSr(increases.length, 'progresija', 'progresije', 'progresija')}` : ''}.`;

  return {
    plan,
    summary,
    reasons,
    weakMuscles: highWeak,
    deload,
    progression,
    goal,
    splitType,
    trainingDays,
  };
}

/** Prompt za Gemini: kratak trenerski komentar na već izgrađen adaptivni plan. */
export function buildAdaptiveFitnessPrompt(result: AdaptiveFitnessResult): string {
  const workouts = result.plan.workouts.map((w) => ({
    day: w.dayName,
    split: w.splitName,
    minutes: w.estimatedMinutes,
    exercises: w.exercises.map((e) => ({
      name: e.exerciseName,
      muscle: e.muscleGroup,
      sets: e.sets,
      reps: `${e.repsMin}-${e.repsMax}`,
      rest: e.restSeconds,
      weight: e.weight ? `${e.weight}${e.weightUnit ?? 'kg'}` : undefined,
    })),
  }));
  return `You are a concise strength coach. Explain the adaptive weekly plan in Serbian (Latin script), 2-3 short sentences, friendly and practical.

Plan summary: ${result.summary}
Reasons: ${result.reasons.join(' | ')}
Weak muscles: ${result.weakMuscles.join(', ') || 'none'}
Deload: ${result.deload ? 'yes' : 'no'}
Workouts: ${JSON.stringify(workouts)}

Return plain text only (no markdown, no JSON).`;
}

/** AI komentar je čist tekst — skida markdown ograde i cap-uje na 400 znakova. */
export function parseAdaptiveFitnessNarrative(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/```(?:\w+)?/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*/g, '')
    .trim();
  if (!cleaned) return null;
  return cleaned.length > 400 ? `${cleaned.slice(0, 397).trimEnd()}…` : cleaned;
}
