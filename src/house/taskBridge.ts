/**
 * DoIT — House modul: most ka glavnoj listi zadataka (Faza 2, tačka 1).
 *
 * Čista logika (bez React-a) — današnje kućne smene pretvara u virtualne
 * `Task`-ove koji žive samo u listi (ne upisuju se u `tasks` ni Firestore):
 *  - `id = house:<taskId>:<key>` — stabilan kroz render, nosi period smene;
 *  - `completed` prati status smene (`done`), `completedAt` iz `shifts`;
 *  - `isImportant` je tačno kad je smena dodeljena trenutnom korisniku;
 *  - marker polja `houseTaskId / houseShiftKey / houseAssignee` govore
 *    akcijama da kompletiranje ide u Kuću (`completeShift`), ne u task CRUD.
 */
import type { Task } from '../types';
import { iso, today } from './dates';
import { assignmentsOn } from './notify';
import type { HouseState } from './types';

export const HOUSE_TASK_ID_PREFIX = 'house:';
export const HOUSE_TASK_TAG = 'kuća';

/** ID virtualnog zadatka u listi: `<taskId>:<periodKey>` sa prefiksom. */
export function houseTaskId(taskId: string, key: string): string {
  return `${HOUSE_TASK_ID_PREFIX}${taskId}:${key}`;
}

/** Da li je zadatak virtualna kućna smena (ne pravi se u `tasks`). */
export function isHouseTask(task: Pick<Task, 'houseTaskId'> | null | undefined): boolean {
  return !!(task && task.houseTaskId);
}

/**
 * Današnje kućne smene kao `Task`-ovi za glavnu listu.
 * Preskaču se smene bez dodeljenog člana (`assigneeId == null`) i `skipped`.
 */
export function houseTasksForDay(s: HouseState, date: Date = today()): Task[] {
  const dayKey = iso(date);
  const out: Task[] = [];

  for (const a of assignmentsOn(s, date)) {
    if (a.status === 'skipped' || !a.assigneeId) continue;

    const member = s.members.find((m) => m.id === a.assigneeId);
    const shift = s.shifts.find((x) => x.taskId === a.task.id && x.key === a.key);
    const completed = a.status === 'done';
    const who = member ? `${member.emoji} ${member.name}`.trim() : 'Član';

    out.push({
      id: houseTaskId(a.task.id, a.key),
      title: a.task.name,
      description: `${who}${a.task.time ? ` · ${a.task.time}` : ''}`,
      priority: 'medium',
      categoryId: '',
      completed,
      completedAt: completed ? (shift?.completedAt ?? undefined) : undefined,
      createdAt: `${dayKey}T00:00`,
      dueDate: `${dayKey}T${a.task.time || '23:59'}`,
      recurring: { type: 'none' },
      subtasks: [],
      tags: [HOUSE_TASK_TAG],
      isImportant: a.assigneeId === s.currentUserId,
      isUrgent: false,
      order: out.length,
      houseTaskId: a.task.id,
      houseShiftKey: a.key,
      houseAssignee: a.assigneeId,
    });
  }

  return out;
}
