/**
 * DoIT — Features/Widget: čista logika za Android home screen widget (Faza 3, tačka 2).
 *
 * Bez React-a i bez Capacitora: iz `Task[]` + `HouseState` izvodi kompaktan
 * `WidgetSnapshot` koji native `DoitWidgetProvider` renderuje preko RemoteViews:
 *  - današnji zadaci (lični sa rokom danas + moje kućne smene za danas) — pending
 *    prvo po vremenu pa prioritetu, završeni na kraju, najviše 5 redova,
 *  - status kupovine + tekst dugmeta („U kupovini sam" / „Završi kupovinu").
 *
 * Isti JSON je wire contract ka Java strani (`snapshot` string u SharedPreferences).
 * Akcije iz widgeta (tap na dugme / red) putuju nazad kroz `parseWidgetActions`.
 */
import type { Task } from '../../types';
import { iso } from '../../house/dates';
import { assignmentsOn, isShoppingActive } from '../../house/notify';
import { houseTaskId } from '../../house/taskBridge';
import type { HouseState } from '../../house/types';

export const WIDGET_MAX_TASKS = 5;
/** Apsolutni plafon redova koje native provider sme da nacrta (i ako snapshot ima više). */
export const WIDGET_HARD_ROW_CAP = 8;
export const WIDGET_DAY_LABELS = ['ned', 'pon', 'uto', 'sre', 'čet', 'pet', 'sub'] as const;

export type WidgetAction =
  | { type: 'toggle_shopping' }
  | { type: 'open_task'; taskId: string };

export interface WidgetTaskItem {
  id: string;
  title: string;
  /** kratka oznaka desno: „18:00" ili „🏠 20:00" */
  meta: string;
  completed: boolean;
}

export interface WidgetSnapshot {
  generatedAt: number;
  /** „pon, 28.12." */
  header: string;
  /** „2 za danas · 1 završeno" / „Nema zadataka za danas" */
  footer: string;
  tasks: WidgetTaskItem[];
  shoppingStatus: string;
  shoppingIdleStatus: string;
  shoppingButton: string;
  shoppingActive: boolean;
  shoppingMine: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** „pon, 28.12." (lokalno vreme) */
export function formatWidgetHeader(now: Date): string {
  const day = WIDGET_DAY_LABELS[now.getDay()];
  return `${day}, ${pad2(now.getDate())}.${pad2(now.getMonth() + 1)}.`;
}

/** Srpski plural za „stavka": 1 stavka, 2 stavke, 5 stavki. */
export function stavkeLabel(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} stavka`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} stavke`;
  return `${n} stavki`;
}

/** `yyyy-mm-dd` iz dueDate: prvih 10 znakova ako je ISO prefiks, inače lokalni `iso(Date)`. */
export function widgetDayKeyOfDue(dueDate: string | undefined): string | null {
  if (!dueDate) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(dueDate);
  if (m) return m[1];
  const d = new Date(dueDate);
  if (!Number.isFinite(d.getTime())) return null;
  return iso(d);
}

/** „HH:mm" iz dueDate ako postoji `T HH:mm`, inače null. */
export function widgetTimeOfDue(dueDate: string | undefined): string | null {
  if (!dueDate) return null;
  const m = /T(\d{2}:\d{2})/.exec(dueDate);
  return m ? m[1] : null;
}

function priorityRank(p: Task['priority'] | undefined): number {
  switch (p) {
    case 'urgent':
      return 0;
    case 'high':
      return 1;
    case 'medium':
      return 2;
    case 'low':
      return 3;
    default:
      return 2;
  }
}

interface Candidate {
  item: WidgetTaskItem;
  completed: boolean;
  time: string;
  priority: number;
  source: number;
  title: string;
}

export interface BuildWidgetSnapshotInput {
  tasks: Task[];
  house?: HouseState | null;
  now?: Date;
  maxTasks?: number;
}

/**
 * Gradi snapshot za widget.
 *  - Lični zadaci: dueDate je danas (i nisu `houseTaskId`), uključujući završene radi brojača.
 *  - Kuća: samo moje smene za danas (`assignmentsOn` → `assigneeId === currentUserId`, bez `skipped`).
 *  - Sortiranje: pending pre završenih → vreme → prioritet → izvor (lični pre kuće) → naslov.
 *  - Redovi: prvih `maxTasks` (klamp 1..WIDGET_HARD_ROW_CAP).
 */
export function buildWidgetSnapshot(input: BuildWidgetSnapshotInput): WidgetSnapshot {
  const now = input.now ?? new Date();
  const house = input.house ?? null;
  const todayKey = iso(now);
  const rawCap = input.maxTasks ?? WIDGET_MAX_TASKS;
  const cap = Math.max(
    1,
    Math.min(WIDGET_HARD_ROW_CAP, Number.isFinite(rawCap) ? Math.floor(rawCap) : WIDGET_MAX_TASKS),
  );

  const candidates: Candidate[] = [];

  for (const task of input.tasks) {
    if (task.houseTaskId) continue;
    if (widgetDayKeyOfDue(task.dueDate) !== todayKey) continue;
    const time = widgetTimeOfDue(task.dueDate) ?? '23:59';
    candidates.push({
      item: {
        id: task.id,
        title: task.title,
        meta: widgetTimeOfDue(task.dueDate) ?? '',
        completed: task.completed,
      },
      completed: task.completed,
      time,
      priority: priorityRank(task.priority),
      source: 0,
      title: task.title,
    });
  }

  if (house) {
    for (const a of assignmentsOn(house, now)) {
      if (a.assigneeId !== house.currentUserId) continue;
      if (a.status === 'skipped') continue;
      const time = a.task.time ?? '23:59';
      const completed = a.status === 'done';
      candidates.push({
        item: {
          id: houseTaskId(a.task.id, a.key),
          title: a.task.name,
          meta: a.task.time ? `🏠 ${a.task.time}` : '🏠',
          completed,
        },
        completed,
        time,
        priority: 2,
        source: 1,
        title: a.task.name,
      });
    }
  }

  candidates.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.time !== b.time) return a.time < b.time ? -1 : 1;
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.source !== b.source) return a.source - b.source;
    return a.title.localeCompare(b.title);
  });

  const totalToday = candidates.length;
  const doneCount = candidates.filter((c) => c.completed).length;
  const pendingCount = totalToday - doneCount;
  const shown = candidates.slice(0, cap);
  const hidden = totalToday - shown.length;

  let footer: string;
  if (totalToday === 0) {
    footer = 'Nema zadataka za danas';
  } else if (pendingCount === 0) {
    footer = `Sve završeno · ${doneCount}`;
  } else {
    footer = `${pendingCount} za danas${doneCount > 0 ? ` · ${doneCount} završeno` : ''}${
      hidden > 0 ? ` · +${hidden}` : ''
    }`;
  }

  let shoppingActive = false;
  let shoppingMine = false;
  let shoppingStatus = 'Lista za kupovinu je prazna';
  let shoppingIdleStatus = 'Lista za kupovinu je prazna';
  let shoppingButton = 'U kupovini sam';

  if (house) {
    shoppingActive = isShoppingActive(house, now);
    shoppingMine = shoppingActive && house.inShoppingBy === house.currentUserId;
    const neededCount = house.list.filter((it) => it.status === 'needed').length;
    shoppingIdleStatus =
      neededCount === 0 ? 'Lista za kupovinu je prazna' : `${stavkeLabel(neededCount)} za kupovinu`;

    if (shoppingMine) {
      shoppingStatus = `Ti si u kupovini${neededCount > 0 ? ` · ${stavkeLabel(neededCount)}` : ''}`;
      shoppingButton = 'Završi kupovinu';
    } else if (shoppingActive) {
      const who = house.members.find((m) => m.id === house.inShoppingBy);
      shoppingStatus = `${who?.name ?? 'Član'} je u kupovini`;
      shoppingButton = 'U kupovini sam';
    } else {
      shoppingStatus = shoppingIdleStatus;
      shoppingButton = 'U kupovini sam';
    }
  }

  return {
    generatedAt: now.getTime(),
    header: formatWidgetHeader(now),
    footer,
    tasks: shown.map((c) => c.item),
    shoppingStatus,
    shoppingIdleStatus,
    shoppingButton,
    shoppingActive,
    shoppingMine,
  };
}

/**
 * Validira akcije koje native widget vrati (`raw` je JSON string iz SharedPreferences
 * ili već parsiran objekat/niz; pojedinačna akcija je takođe prihvaćena).
 * Nepoznati tipovi i `open_task` bez taskId se odbacuju; cap 20.
 */
export function parseWidgetActions(raw: unknown): WidgetAction[] {
  if (raw === null || raw === undefined) return [];
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  const list: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
  const out: WidgetAction[] = [];
  for (const entry of list) {
    if (out.length >= 20) break;
    if (!entry || typeof entry !== 'object') continue;
    const v = entry as Record<string, unknown>;
    if (v.type === 'toggle_shopping') {
      out.push({ type: 'toggle_shopping' });
    } else if (v.type === 'open_task') {
      if (typeof v.taskId === 'string' && v.taskId.trim()) {
        out.push({ type: 'open_task', taskId: v.taskId.trim() });
      }
    }
  }
  return out;
}
