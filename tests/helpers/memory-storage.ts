/**
 * Minimalan in-memory `localStorage` za testove (Node nema DOM).
 * Koriste ga testovi za `core/storage` i `core/backup`.
 */
export class MemoryStorage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  clear(): void {
    this.map.clear();
  }

  /** helper za testove */
  seed(entries: Record<string, string>): void {
    for (const [key, value] of Object.entries(entries)) this.map.set(key, value);
  }

  dump(): Record<string, string> {
    return Object.fromEntries(this.map.entries());
  }
}

/** Stavi memory storage kao globalni localStorage i vrati function za čišćenje. */
export function useMemoryLocalStorage(): { storage: MemoryStorage; restore: () => void } {
  const globalRef = globalThis as unknown as { localStorage?: unknown };
  const previous = globalRef.localStorage;
  const storage = new MemoryStorage();
  globalRef.localStorage = storage;

  return {
    storage,
    restore: () => {
      if (previous === undefined) {
        delete globalRef.localStorage;
      } else {
        globalRef.localStorage = previous;
      }
    },
  };
}