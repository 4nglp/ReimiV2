import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Cover from './ui/Cover';
import { BackIcon, SearchIcon } from './ui/icons';
import { useLoad } from '../lib/load';
import { findAnime } from '../sources/anime';
import { mangaSources } from '../sources/manga';

const animeSources: Record<string, string> = {
  animerco: 'Animerco',
};

const sourceName = (source: string) =>
  mangaSources[source]?.name ?? animeSources[source];

const canSearch = (source: string) =>
  source in animeSources || !!mangaSources[source]?.search;

type Suggestion = {
  to: string;
  title: string;
  posterURL: string;
  /** Its author, or type and year */
  note?: string;
};

async function suggest(source: string, term: string): Promise<Suggestion[]> {
  if (source in animeSources) return findAnime(term);
  const found = (await mangaSources[source].search?.(term)) ?? [];
  return found.map(({ path, title, posterUrl, author }) => ({
    to: `/${source}/manga/${path}`,
    title,
    posterURL: posterUrl,
    note: author,
  }));
}

function useDebounced<T>(value: T, delay: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

const MAX_SUGGESTIONS = 6;

function SearchBox({ source }: { source: string }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const term = useDebounced(query.trim(), 300);
  const live = canSearch(source) && open && term.length >= 2;
  const { data } = useLoad(live ? `suggest:${source}:${term}` : null, () =>
    suggest(source, term),
  );
  const suggestions = live ? (data ?? []).slice(0, MAX_SUGGESTIONS) : [];
  const expanded = suggestions.length > 0;

  useEffect(() => {
    setQuery('');
    setOpen(false);
  }, [pathname]);

  useEffect(() => setActive(-1), [term]);

  useEffect(() => {
    const focus = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.code === 'Slash' &&
        !e.ctrlKey &&
        !e.altKey &&
        !target.closest('input, textarea, dialog')
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, []);

  const goTo = (path: string) => {
    setOpen(false);
    input.current?.blur();
    navigate(path);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (expanded && active >= 0) {
      goTo(suggestions[active].to);
    } else if (query.trim()) {
      goTo(`/${source}/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (expanded) setOpen(false);
      else input.current?.blur();
    } else if (expanded && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const slots = suggestions.length + 1;
      // -1 is the text field itself
      setActive((i) => ((i + 1 + step + slots) % slots) - 1);
    }
  };

  return (
    <form
      role="search"
      onSubmit={submit}
      className="relative w-80 transition-[width] duration-200 ease-out focus-within:w-[440px]"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <input
        ref={input}
        role="combobox"
        aria-label={`Search ${sourceName(source)}`}
        aria-expanded={expanded}
        aria-controls="search-suggestions"
        aria-autocomplete="list"
        aria-activedescendant={
          expanded && active >= 0 ? `suggestion-${active}` : undefined
        }
        placeholder={`Search ${sourceName(source)}`}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className="field peer h-10 w-full bg-surface/90 pe-12 ps-11"
      />
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted transition-colors duration-150 peer-focus:text-ink"
      />
      <kbd
        aria-hidden
        className="pointer-events-none absolute end-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded border border-line font-sans text-xs text-muted peer-focus:hidden"
      >
        /
      </kbd>
      <ul
        id="search-suggestions"
        role="listbox"
        aria-label="Suggestions"
        hidden={!expanded}
        className={`absolute inset-x-0 top-full z-40 mt-2 origin-top rounded border border-line bg-paper p-1.5 shadow-[0_16px_40px_rgb(0_0_0/0.6)] ${expanded ? 'pop' : ''}`}
      >
        {suggestions.map((entry, i) => (
          <li
            key={entry.to}
            id={`suggestion-${i}`}
            role="option"
            aria-selected={i === active}
          >
            <button
              type="button"
              tabIndex={-1}
              onMouseEnter={() => setActive(i)}
              onClick={() => goTo(entry.to)}
              className={`flex w-full items-center gap-3 rounded p-2 text-start ${i === active ? 'bg-surface' : ''}`}
            >
              <Cover
                src={entry.posterURL}
                title={entry.title}
                eager
                className="h-14 w-10 !rounded"
              />
              <span className="min-w-0 flex-1">
                <bdi className="block truncate font-medium">{entry.title}</bdi>
                {entry.note && (
                  <bdi className="block truncate text-sm text-muted">
                    {entry.note}
                  </bdi>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </form>
  );
}

export default function TopBar({ solid }: { solid: boolean }) {
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const [source, setSource] = useState('3asq');

  // Search stays on the last source visited while in the library or settings.
  const current = pathname.split('/')[1];
  useEffect(() => {
    if (canSearch(current)) setSource(current);
  }, [current]);
  const scope = canSearch(current) ? current : source;

  return (
    <header
      // Stops short of the scrollbar, which belongs to the page below.
      className={`absolute left-0 right-[10px] top-0 z-30 flex h-16 items-center justify-between gap-4 px-8 transition-colors duration-200 ${solid ? 'bg-paper' : ''}`}
    >
      <button
        type="button"
        title="Back (Esc)"
        disabled={key === 'default'}
        onClick={() => navigate(-1)}
        className="btn -ms-3 px-3 text-ink hover:bg-surface"
      >
        <BackIcon aria-hidden className="h-[18px] w-[18px]" />
        Back
      </button>
      <SearchBox source={scope} />
    </header>
  );
}
