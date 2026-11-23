// Browser-only state read through useSyncExternalStore, so the server render and the first client
// render agree (no hydration mismatch) and no effect has to copy external state into React state.
import { useCallback, useSyncExternalStore } from 'react';

/** Fired on window after any write, with the key as detail. */
export const STORED_EVENT = 'racecraft:stored';

const never = (): (() => void) => () => undefined;

let webGlProbe: boolean | null = null;
function probeWebGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null || canvas.getContext('webgl') !== null;
  } catch (error: unknown) {
    console.error('WebGL probe failed', error);
    return false;
  }
}

/** 'unknown' on the server and during hydration, then the real answer. */
export function useWebGl(): 'unknown' | 'yes' | 'no' {
  const snapshot = (): 'yes' | 'no' => {
    webGlProbe ??= probeWebGl();
    return webGlProbe ? 'yes' : 'no';
  };
  return useSyncExternalStore(never, snapshot, () => 'unknown');
}

const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, { readonly raw: string | null; readonly value: unknown }>();
/** Fallback when localStorage throws: values then live as long as the page. */
const memory = new Map<string, string>();

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch (error: unknown) {
    console.warn(`localStorage unavailable for ${key}; keeping it for this page only`, error);
    return memory.get(key) ?? null;
  }
}

/**
 * A JSON value in localStorage, shared by every component using the same key and kept in sync across
 * tabs. Storage can be unavailable (privacy modes, sandboxes): the value then lives for the page only.
 */
export function useStoredJson<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): readonly [T, (next: T) => void] {
  const subscribe = useCallback((notify: () => void) => {
    const set = listeners.get(key) ?? new Set();
    set.add(notify);
    listeners.set(key, set);
    const onStorage = (event: StorageEvent): void => { if (event.key === key) notify(); };
    // Same tab, another bundle (islands and inline scripts may each have their own copy of this module).
    const onStored = (event: Event): void => { if (event instanceof CustomEvent && event.detail === key) notify(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener(STORED_EVENT, onStored);
    return () => {
      set.delete(notify);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(STORED_EVENT, onStored);
    };
  }, [key]);
  const getSnapshot = (): T => {
    const raw = readRaw(key);
    const cached = cache.get(key);
    if (cached !== undefined && cached.raw === raw) return cached.value as T;
    let value: T = fallback;
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (isValid(parsed)) value = parsed;
      } catch (error: unknown) {
        console.warn(`Ignoring corrupt ${key}`, error);
      }
    }
    cache.set(key, { raw, value });
    return value;
  };
  const value = useSyncExternalStore(subscribe, getSnapshot, () => fallback);
  const write = (next: T): void => {
    const raw = JSON.stringify(next);
    try {
      localStorage.setItem(key, raw);
      memory.delete(key);
    } catch (error: unknown) {
      console.warn(`Could not save ${key}; keeping it for this page only`, error);
      memory.set(key, raw);
    }
    cache.set(key, { raw: readRaw(key), value: next });
    for (const notify of listeners.get(key) ?? []) notify();
    window.dispatchEvent(new CustomEvent<string>(STORED_EVENT, { detail: key }));
  };
  return [value, write] as const;
}

/**
 * Current value of a CSS colour token (e.g. '--color-accent'), following theme switches (the toggle
 * flips data-theme on <html>; the system theme can change too). For places CSS can't reach (WebGL).
 */
export function useThemeToken(name: string, fallback: string): string {
  const subscribe = useCallback((notify: () => void) => {
    const observer = new MutationObserver(notify);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const scheme = window.matchMedia('(prefers-color-scheme: light)');
    scheme.addEventListener('change', notify);
    return () => {
      observer.disconnect();
      scheme.removeEventListener('change', notify);
    };
  }, []);
  const read = (): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  return useSyncExternalStore(subscribe, read, () => fallback);
}

/** true when the reader asked for reduced motion; follows changes. false on the server. */
export function useReducedMotion(): boolean {
  const subscribe = useCallback((notify: () => void) => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    query.addEventListener('change', notify);
    return () => query.removeEventListener('change', notify);
  }, []);
  return useSyncExternalStore(subscribe, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => false);
}
