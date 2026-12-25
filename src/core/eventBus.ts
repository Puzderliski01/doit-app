/**
 * DoIT — laki tipizirani event bus (uzor: LifeOS `core/event-bus.js`).
 *
 * Služi za komuniciranje između modula bez međusobnog importovanja
 * (npr. `study:session-completed` → notifikacije / home statistika).
 *
 * Pravilo: modul emituje sopstvene događaje, nikad ne dira tuđe stanje.
 */

export type DoitEventMap = {
  /** Zadatak je dodat/izmenjen/obrisan/završen. */
  'tasks:changed': { action: 'create' | 'update' | 'delete' | 'toggle'; taskId?: string };
  /** Završena sesija učenja (Study modul). */
  'study:session-completed': { subjectId: string; minutes: number; date: string };
  /** Završen fokus ciklus (Pomodoro). */
  'study:focus-completed': { subjectId: string | null; cycles: number; minutes: number };
  /** Promenjene postavke (tema, jezik, ciljevi…). */
  'settings:changed': { key: string };
  /** Podaci su vraćeni iz backup-a. */
  'backup:restored': { keys: number };
  /** Lokalni podaci su obrisani (Settings → Clear Data). */
  'data:cleared': { cleared: true };
};

export type DoitEventName = keyof DoitEventMap;

type Handler<T> = (payload: T) => void;

export function createEventBus<Events extends Record<string, unknown> = DoitEventMap>() {
  const listeners = new Map<string, Set<Handler<never>>>();

  function on<K extends keyof Events & string>(event: K, handler: Handler<Events[K]>): () => void {
    let set = listeners.get(event);
    if (!set) {
      set = new Set();
      listeners.set(event, set);
    }
    set.add(handler as Handler<never>);

    return () => {
      set!.delete(handler as Handler<never>);
      if (set!.size === 0) listeners.delete(event);
    };
  }

  function once<K extends keyof Events & string>(event: K, handler: Handler<Events[K]>): () => void {
    const off = on(event, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  function emit<K extends keyof Events & string>(event: K, payload: Events[K]): void {
    const set = listeners.get(event);
    if (!set) return;
    for (const handler of [...set]) {
      (handler as Handler<Events[K]>)(payload);
    }
  }

  function clear(): void {
    listeners.clear();
  }

  return { on, once, emit, clear };
}

export const eventBus = createEventBus();