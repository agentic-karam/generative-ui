import { clear, createStore, del, get, set, type UseStore } from 'idb-keyval';
import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { registerLocalData } from './registry';

type Options = { writeDelayMs: number };

/**
 * Zustand persistence on IndexedDB. Values are stored as objects (structured
 * clone), never JSON strings, and writes are debounced: a store that changes
 * every frame costs one clone per quiet period, not one per change.
 */
export function createIdbStorage<S>(name: string, { writeDelayMs }: Options): PersistStorage<S> {
  // Trap: one database per store. A second object store added to an existing database is
  // never created, because its upgrade callback does not run again at the same version.
  let store: UseStore | null = null;
  const db = () => {
    store ??= createStore(`zuesly-${name}`, 'state');
    return store;
  };

  let pending: { key: string; value: StorageValue<S> } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function flush() {
    timer = null;
    if (!pending) return;
    const { key, value } = pending;
    pending = null;
    void set(key, value, db()).catch(() => undefined);
  }

  registerLocalData(async () => {
    if (timer) clearTimeout(timer);
    timer = null;
    pending = null;
    await clear(db());
  });

  return {
    getItem: async (key) => (await get<StorageValue<S>>(key, db())) ?? null,
    setItem(key, value) {
      pending = { key, value };
      timer ??= setTimeout(flush, writeDelayMs);
    },
    removeItem: (key) => del(key, db()),
  };
}
