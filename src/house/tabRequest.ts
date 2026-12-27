/**
 * DoIT — House modul: zahtev za otvaranje pod-taba (Faza 3, tačka 3 — Brze akcije).
 *
 * `HouseView` je lazy-učitan i drži svoj `tab` u lokalnom state-u, pa spoljni
 * pozivaoci (Android shortcut „Lista za kupovinu", buduće prečice) ne mogu
 * direktno da ga prebace na željeni tab. Ovaj mali kanal to rešava:
 *  - ako je `HouseView` montiran → tab se menja odmah (subscriber),
 *  - ako nije → zahtev ostaje u `pending` i `HouseView` ga preuzme na mount-u
 *    (`consumePendingHouseTab`).
 *
 * Čista logika bez React-a i bez DOM-a — lako se testira.
 */

export type HouseTabId = 'danas' | 'zadaci' | 'lista' | 'kuca';

export const HOUSE_TAB_IDS: readonly HouseTabId[] = ['danas', 'zadaci', 'lista', 'kuca'];

export function isHouseTabId(value: unknown): value is HouseTabId {
  return typeof value === 'string' && (HOUSE_TAB_IDS as readonly string[]).includes(value);
}

type HouseTabListener = (tab: HouseTabId) => void;

const listeners = new Set<HouseTabListener>();
let pending: HouseTabId | null = null;

/** Zatraži prelazak na pod-tab Kuće (odmah ako je Kuća otvorena, inače na sledeći mount). */
export function requestHouseTab(tab: HouseTabId): void {
  if (listeners.size > 0) {
    for (const listener of [...listeners]) listener(tab);
    return;
  }
  pending = tab;
}

/** Preuzmi i očisti pending zahtev (zove `HouseView` pri inicijalizaciji taba). */
export function consumePendingHouseTab(): HouseTabId | null {
  const tab = pending;
  pending = null;
  return tab;
}

/** Slušaj zahteve dok je `HouseView` montiran. Vraća cleanup funkciju. */
export function onHouseTabRequest(listener: HouseTabListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test-only: očisti sve pending zahteve i listenere. */
export function resetHouseTabRequests(): void {
  listeners.clear();
  pending = null;
}
