if (typeof document !== 'undefined') {
  await import('@testing-library/jest-dom/vitest');
  const { configure } = await import('@testing-library/react');
  // T4: findBy*/waitFor default to 1 s. Under the full parallel suite a Stats
  // render occasionally needed longer (statsMerge flaked once). More time, same
  // assertions. (The single detectPRs flake does not use waitFor; see report 11.)
  configure({ asyncUtilTimeout: 3000 });
}
import 'fake-indexeddb/auto';
import { loadTranslations } from '../constants/translations';

// S7: dictionaries are lazy in the app; tests read both synchronously.
await Promise.all([loadTranslations('en'), loadTranslations('es')]);

// Node 24+ ships an experimental global `localStorage` accessor that shadows
// jsdom's Storage with `undefined` unless --localstorage-file is provided.
// Check the descriptor first where possible and restore standard Storage semantics.
const storageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const needsMemoryStorage =
  !storageDesc ||
  (typeof storageDesc.value === 'undefined' && typeof (globalThis as any).localStorage === 'undefined');
if (needsMemoryStorage) {
  const createMemoryStorage = (): Storage => {
    const store = new Map<string, string>();
    return {
      get length() {
        return store.size;
      },
      clear: () => {
        store.clear();
      },
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      key: (index: number) => [...store.keys()][index] ?? null,
      removeItem: (key: string) => {
        store.delete(key);
      },
      setItem: (key: string, value: string) => {
        store.set(key, String(value));
      },
    } as Storage;
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });
}

if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    window.matchMedia = (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });
  }

  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
}
