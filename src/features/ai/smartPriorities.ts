/**
 * DoIT — Faza 4 / 2: Pametni prioriteti (čista logika, bez React-a).
 *
 * Ajzenhauerova matrica se popunjava sama na osnovu rokova, prioriteta,
 * podzadataka i navika po kategoriji (koliko često korisnik završava zadatke
 * te kategorije). Rezultat je predlog po zadatku — UI ga primenjuje kroz
 * postojeći `handleMoveQuadrant`.
 */
import type { Priority, Task } from '../../types';

export type Quadrant = 1 | 2 | 3 | 4;

export interface CategoryHabit {
  total: number;
  completed: number;
  completionRate: number;
}

export interface SmartPriorityContext {
  now?: Date;
  /** Ako se ne prosledi, računa se iz svih zadataka. */
  categoryHabits?: Record<string, CategoryHabit>;
}

export interface SmartPrioritySuggestion {
  taskId: string;
  title: string;
  isUrgent: boolean;
  isImportant: boolean;
  priority: Priority;
  quadrant: Quadrant;
  urgencyScore: number;
  importanceScore: number;
  changed: boolean;
  reason: string;
}

const PRIORITY_URGENCY: Record<Priority, number> = { urgent: 25, high: 12, medium: 4, low: 0 };
const PRIORITY_IMPORTANCE: Record<Priority, number> = { urgent: 60, high: 45, medium: 25, low: 10 };
const URGENT_THRESHOLD = 58;
const IMPORTANT_THRESHOLD = 45;
const DAY_MS = 86400000;

export function quadrantOf(isUrgent: boolean, isImportant: boolean): Quadrant {
  if (isUrgent && isImportant) return 1;
  if (!isUrgent && isImportant) return 2;
  if (isUrgent && !isImportant) return 3;
  return 4;
}

export function computeCategoryHabits(tasks: Task[]): Record<string, CategoryHabit> {
  const habits: Record<string, CategoryHabit> = {};
  for (const t of tasks) {
    if (t.houseTaskId) continue;
    const h = habits[t.categoryId] ?? { total: 0, completed: 0, completionRate: 0 };
    h.total += 1;
    if (t.completed) h.completed += 1;
    habits[t.categoryId] = h;
  }
  for (const key of Object.keys(habits)) {
    const h = habits[key];
    h.completionRate = h.total > 0 ? h.completed / h.total : 0;
  }
  return habits;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Razlika u danima između lokalnog datuma roka i danas (negativno = prekoračeno). */
function dueDayDiff(task: Task, now: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(task.dueDate || '');
  if (!m) return null;
  const due = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = startOfDay(now);
  return Math.round((due.getTime() - today.getTime()) / DAY_MS);
}

function dueReason(daysUntilDue: number | null, now: Date, task: Task): string | null {
  if (daysUntilDue === null) return null;
  if (daysUntilDue < 0) {
    return daysUntilDue === -1 ? 'rok je prošao juče' : `rok je prošao pre ${Math.abs(daysUntilDue)} dana`;
  }
  if (daysUntilDue === 0) {
    // Ako je rok danas ali je sat već prošao, tretiramo kao prekoračenje u opisu.
    const due = new Date(task.dueDate);
    if (!Number.isNaN(due.getTime()) && due.getTime() < now.getTime()) return 'rok je danas istekao';
    return 'rok je danas';
  }
  if (daysUntilDue === 1) return 'rok je sutra';
  if (daysUntilDue <= 7) return `rok za ${daysUntilDue} dana`;
  return null;
}

export function suggestTaskQuadrant(
  task: Task,
  ctx: SmartPriorityContext = {},
  allTasks: Task[] = [],
): SmartPrioritySuggestion {
  const now = ctx.now ?? new Date();
  const habits = ctx.categoryHabits ?? computeCategoryHabits(allTasks.length > 0 ? allTasks : [task]);
  const daysUntilDue = dueDayDiff(task, now);
  const habit = habits[task.categoryId];

  // --- Hitnost (urgency) ---
  let urgencyScore = 8;
  if (daysUntilDue !== null) {
    if (daysUntilDue < 0) {
      urgencyScore = 100 + Math.min(20, Math.abs(daysUntilDue) * 2);
    } else if (daysUntilDue === 0) {
      const due = new Date(task.dueDate);
      const passed = !Number.isNaN(due.getTime()) && due.getTime() < now.getTime();
      urgencyScore = passed ? 92 : 85;
    } else if (daysUntilDue === 1) {
      urgencyScore = 68;
    } else if (daysUntilDue <= 2) {
      urgencyScore = 60;
    } else if (daysUntilDue <= 7) {
      urgencyScore = 35;
    } else {
      urgencyScore = 10;
    }
  }
  urgencyScore += PRIORITY_URGENCY[task.priority] ?? 0;
  if (task.isUrgent) urgencyScore += 20;
  const openSubtasks = task.subtasks.filter((s) => !s.completed).length;
  if (openSubtasks >= 4) urgencyScore += 5;
  if (task.recurring && task.recurring.type !== 'none') urgencyScore += 4;

  // --- Važnost (importance) ---
  let importanceScore = PRIORITY_IMPORTANCE[task.priority] ?? 25;
  if (task.isImportant) importanceScore += 35;
  if (daysUntilDue !== null) {
    if (daysUntilDue < 0) importanceScore += 15;
    else if (daysUntilDue <= 3) importanceScore += 15;
    else if (daysUntilDue <= 7) importanceScore += 5;
  }
  if (task.recurring && task.recurring.type !== 'none') importanceScore += 5;
  if (task.subtasks.length >= 2) importanceScore += 5;
  if (habit && habit.total >= 3 && habit.completionRate >= 0.7) importanceScore += 20;
  // Prekoračen rok je po definiciji stvar koja se sada mora rešiti → važna.
  if (daysUntilDue !== null && daysUntilDue < 0) {
    importanceScore = Math.max(importanceScore, 50);
  }

  urgencyScore = Math.round(urgencyScore);
  importanceScore = Math.round(importanceScore);

  const isUrgent = urgencyScore >= URGENT_THRESHOLD;
  const isImportant = importanceScore >= IMPORTANT_THRESHOLD;
  const quadrant = quadrantOf(isUrgent, isImportant);

  // Preporučeni prioritet iz kvadranta + blizine roka.
  let priority: Priority;
  if (daysUntilDue !== null && daysUntilDue <= 0) {
    priority = 'urgent';
  } else if (quadrant === 1) {
    priority = 'high';
  } else if (quadrant === 2) {
    priority = 'high';
  } else if (quadrant === 3) {
    priority = daysUntilDue !== null && daysUntilDue <= 2 ? 'high' : 'medium';
  } else {
    priority = 'low';
  }

  const reasons: string[] = [];
  const dueText = dueReason(daysUntilDue, now, task);
  if (dueText) reasons.push(dueText);
  if (task.priority === 'urgent' || task.priority === 'high') {
    reasons.push(task.priority === 'urgent' ? 'označen kao urgentan' : 'visok prioritet');
  }
  if (habit && habit.total >= 3 && habit.completionRate >= 0.7) {
    reasons.push(`često završavaš ovu kategoriju (${Math.round(habit.completionRate * 100)}%)`);
  }
  if (task.recurring && task.recurring.type !== 'none') reasons.push('ponavljajući zadatak');
  if (openSubtasks > 0) reasons.push(`${openSubtasks} otvorenih podzadataka`);
  if (reasons.length === 0) reasons.push('bez bližeg roka i bez oznaka hitnosti');

  const reason = reasons.slice(0, 2).join(' · ');
  const changed =
    !!task.isUrgent !== isUrgent ||
    !!task.isImportant !== isImportant ||
    task.priority !== priority;

  return {
    taskId: task.id,
    title: task.title,
    isUrgent,
    isImportant,
    priority,
    quadrant,
    urgencyScore,
    importanceScore,
    changed,
    reason,
  };
}

/** Predlozi za sve otvorene lične zadatke kod kojih predlog menja trenutno stanje. */
export function buildSmartPrioritySuggestions(
  tasks: Task[],
  ctx: SmartPriorityContext = {},
): SmartPrioritySuggestion[] {
  const habits = ctx.categoryHabits ?? computeCategoryHabits(tasks);
  const out: SmartPrioritySuggestion[] = [];
  for (const task of tasks) {
    if (task.completed || task.houseTaskId) continue;
    const s = suggestTaskQuadrant(task, { ...ctx, categoryHabits: habits }, tasks);
    if (s.changed) out.push(s);
  }
  const QUAD_ORDER: Record<Quadrant, number> = { 1: 0, 2: 1, 3: 2, 4: 3 };
  return out.sort(
    (a, b) =>
      QUAD_ORDER[a.quadrant] - QUAD_ORDER[b.quadrant] ||
      b.urgencyScore + b.importanceScore - (a.urgencyScore + a.importanceScore) ||
      a.taskId.localeCompare(b.taskId),
  );
}

/** Primeni predlog na kopiju zadatka (isti oblik koji čuva `handleMoveQuadrant`). */
export function applySmartPrioritySuggestion(task: Task, suggestion: SmartPrioritySuggestion): Task {
  return {
    ...task,
    isUrgent: suggestion.isUrgent,
    isImportant: suggestion.isImportant,
    priority: suggestion.priority,
  };
}

export const QUADRANT_LABELS: Record<Quadrant, string> = {
  1: 'Urgentno i važno',
  2: 'Važno, nije hitno',
  3: 'Hitno, nije važno',
  4: 'Nije hitno ni važno',
};
