// Quick search (⌘K / Ctrl+K or "/"): jump to any race, track or page. The index is a static JSON built
// at build time and fetched the first time the dialog opens; matching ignores accents and case.
import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';

const noSubscription = (): (() => void) => () => undefined;
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';

export interface SearchItem {
  readonly kind: 'race' | 'track' | 'page';
  readonly title: string;
  readonly detail: string;
  readonly href: string;
  /** Extra words that should match (circuit, country, upstream name). */
  readonly keywords: string;
}

const fold = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function searchItems(items: readonly SearchItem[], query: string, limit = 8): SearchItem[] {
  const words = fold(query).split(/\s+/).filter((word) => word !== '');
  if (words.length === 0) return items.slice(0, limit);
  return items
    .map((item) => {
      const title = fold(item.title);
      const haystack = `${title} ${fold(item.detail)} ${fold(item.keywords)}`;
      if (!words.every((word) => haystack.includes(word))) return null;
      const score = words.reduce((sum, word) => sum + (title.startsWith(word) ? 3 : title.includes(word) ? 2 : 1), 0);
      return { item, score };
    })
    .filter((entry): entry is { item: SearchItem; score: number } => entry !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

type IndexLoad = { readonly state: 'idle' | 'loading' | 'failed' } | { readonly state: 'ready'; readonly items: readonly SearchItem[] };

export default function QuickSearch({ locale, url }: { readonly locale: Locale; readonly url: string }) {
  const { t } = i18n(locale);
  const copy = t.search;
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // Enter pressed before the index arrived: open the best match as soon as it does (written in handlers only).
  const pendingEnter = useRef<string | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [searchIndex, setIndex] = useState<IndexLoad>({ state: 'idle' });
  const shortcut = useSyncExternalStore(noSubscription, () => (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'), () => '⌘K');
  const results = searchIndex.state === 'ready' ? searchItems(searchIndex.items, query) : [];

  const open = (): void => {
    setQuery('');
    setActive(0);
    if (searchIndex.state === 'idle' || searchIndex.state === 'failed') {
      setIndex({ state: 'loading' });
      fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json() as Promise<SearchItem[]>;
        })
        .then((items) => {
          setIndex({ state: 'ready', items });
          const waiting = pendingEnter.current;
          pendingEnter.current = null;
          const target = waiting === null ? undefined : searchItems(items, waiting)[0];
          if (target !== undefined) window.location.assign(target.href);
        })
        .catch((error: unknown) => {
          console.error('Search index failed to load', error);
          setIndex({ state: 'failed' });
        });
    }
    dialog.current?.showModal();
    input.current?.focus();
  };

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
      const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName));
      if (((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') || (event.key === '/' && !typing)) {
        event.preventDefault();
        // Same path as a click, so the shortcut also loads the index the first time.
        if (dialog.current?.open !== true) trigger.current?.click();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onListKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    // Esc closes at once (a search input would otherwise only clear itself first).
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.current?.close();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((results.length + active + step) % Math.max(1, results.length));
    } else if (event.key === 'Enter') {
      if (searchIndex.state !== 'ready') {
        pendingEnter.current = event.currentTarget.value;
        return;
      }
      const target = results[active];
      if (target !== undefined) window.location.assign(target.href);
    }
  };

  return (
    <>
      <button ref={trigger} type="button" className="btn !min-h-8 !px-2 text-fog" onClick={open} aria-keyshortcuts="Meta+K Control+K /" title={copy.open}>
        <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span className="sr-only sm:not-sr-only">{copy.button}</span>
        <kbd className="hidden rounded border border-line px-1 text-[10px] sm:inline" aria-hidden="true">{shortcut}</kbd>
      </button>
      <dialog ref={dialog} className="quick-search" aria-labelledby={`${id}-label`} onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
        <div className="p-3">
          <label id={`${id}-label`} htmlFor={`${id}-input`} className="sr-only">{copy.label}</label>
          <input
            ref={input} id={`${id}-input`} className="input w-full !text-base" type="search" placeholder={copy.placeholder} autoComplete="off"
            role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={results[active] === undefined ? undefined : `${id}-option-${active}`}
            value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={onListKey}
          />
          <ul id={`${id}-list`} role="listbox" className="mt-2 max-h-[50vh] overflow-y-auto" aria-label={copy.label}>
            {results.length === 0 && <li className="p-3 text-sm text-fog" role="status">{searchIndex.state === 'loading' || searchIndex.state === 'idle' ? t.common.loading : searchIndex.state === 'failed' ? copy.failed : copy.empty}</li>}
            {results.map((item, index) => (
              // Options hold no link (no interactive element inside an option): Enter or a click opens the page.
              // The input's Enter handler is the keyboard path (combobox pattern).
              <li key={item.href} id={`${id}-option-${index}`} role="option" aria-selected={index === active}
                className="search-result flex cursor-pointer items-baseline justify-between gap-3 rounded-md px-3 py-2"
                onMouseEnter={() => setActive(index)} onClick={() => window.location.assign(item.href)}>
                <span><span className="font-semibold">{item.title}</span> <span className="text-sm text-fog">{item.detail}</span></span>
                <span className="text-xs text-fog">{copy.kind[item.kind]}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 px-1 text-xs text-fog">{copy.hint}</p>
        </div>
      </dialog>
    </>
  );
}
