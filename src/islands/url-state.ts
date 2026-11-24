// Shareable links: islands keep small choices (which drivers a chart shows) in the query string, and
// read them back through useSyncExternalStore, so the server render and the first client render agree.
import { useCallback, useSyncExternalStore } from 'react';

/** Fired on window after an island rewrites the query string (history.replaceState fires nothing). */
export const URL_EVENT = 'racecraft:url';

const DRIVER_CODE = /^[A-Z]{3}$/;

/**
 * Drivers listed in `?<key>=VER-NOR-LEC`. Absent → null (use the default); present but empty → an
 * empty list (the reader cleared the chart). Unknown or malformed codes are dropped, never trusted.
 */
export function driversFromSearch(search: string, key: string, available: ReadonlySet<string>): readonly string[] | null {
  const raw = new URLSearchParams(search).get(key);
  if (raw === null) return null;
  if (raw === '') return [];
  const codes = raw.split('-').filter((code) => DRIVER_CODE.test(code) && available.has(code));
  return [...new Set(codes)];
}

export function driversToParam(codes: Iterable<string>): string {
  return [...codes].join('-');
}

/** Replace one query parameter without a navigation (null removes it), then tell the other islands. */
export function writeSearchParam(key: string, value: string | null): void {
  const url = new URL(window.location.href);
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  window.history.replaceState(window.history.state, '', url);
  window.dispatchEvent(new CustomEvent(URL_EVENT, { detail: key }));
}

const subscribeSearch = (notify: () => void): (() => void) => {
  window.addEventListener('popstate', notify);
  window.addEventListener(URL_EVENT, notify);
  return () => {
    window.removeEventListener('popstate', notify);
    window.removeEventListener(URL_EVENT, notify);
  };
};

/** The current query string: '' on the server and during hydration, then the real one. */
export function useSearch(): string {
  return useSyncExternalStore(subscribeSearch, () => window.location.search, () => '');
}

/**
 * Width in CSS pixels of an element set through a callback ref (`ref={setElement}`), kept current with
 * a ResizeObserver. 0 on the server, during hydration and before the element exists.
 */
export function useElementWidth(element: HTMLElement | null): number {
  const subscribe = useCallback((notify: () => void) => {
    if (element === null || typeof ResizeObserver === 'undefined') return () => undefined;
    const observer = new ResizeObserver(notify);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return useSyncExternalStore(subscribe, () => Math.round(element?.clientWidth ?? 0), () => 0);
}

/**
 * Charts keep their 760-unit viewBox (scaled down, text shrinks a little) from 640 px up; below that
 * they are drawn at the container's own width so 12 px text stays 12 px and nothing scrolls sideways.
 * Returns null while the width is unknown (server, hydration): render the wide chart in a scroller.
 */
export const NARROW_CHART_BELOW = 640;
export function chartWidthFor(containerWidth: number): number | null {
  if (containerWidth <= 0) return null;
  return containerWidth < NARROW_CHART_BELOW ? Math.max(280, containerWidth) : null;
}
