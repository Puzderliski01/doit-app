/**
 * DoIT — Features/QuickActions: čista logika za Android app shortcuts (Faza 3, tačka 3).
 *
 * Static shortcuts (dugi pritisak na ikonicu aplikacije) šalju intent sa
 * extra `doitShortcutAction` (string) na MainActivity. Native plugin
 * `DoitShortcuts` taj string prosleđuje JS-u kao `{ action }`; `parseQuickAction`
 * ga validira u zatvoren skup akcija:
 *  - `new_task`  → otvori modal za novi zadatak,
 *  - `open_list` → otvori Kuća → Lista (lista za kupovinu).
 *
 * Nepoznato / prazno / pogrešnog tipa → `null` (fail closed).
 */

export const QUICK_ACTION_IDS = ['new_task', 'open_list'] as const;
export type QuickActionId = (typeof QUICK_ACTION_IDS)[number];

export const QUICK_ACTION_LABELS: Record<QuickActionId, string> = {
  new_task: 'Novi zadatak',
  open_list: 'Lista za kupovinu',
};

export function isQuickActionId(value: unknown): value is QuickActionId {
  return typeof value === 'string' && (QUICK_ACTION_IDS as readonly string[]).includes(value);
}

export function quickActionLabel(action: QuickActionId): string {
  return QUICK_ACTION_LABELS[action];
}

/**
 * Parsira akciju iz native odgovora:
 *  - string (`"new_task"`) → trim → validacija,
 *  - objekat (`{ action: "open_list" }`) → validacija `action` polja,
 *  - sve ostalo (null, broj, niz, nepoznat string) → `null`.
 */
export function parseQuickAction(raw: unknown): QuickActionId | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return isQuickActionId(trimmed) ? trimmed : null;
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const value = (raw as Record<string, unknown>).action;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return isQuickActionId(trimmed) ? trimmed : null;
    }
  }
  return null;
}
