import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Bell from './Bell';
import LibrarySearch from './LibrarySearch';
import PeopleSearch from './profile/PeopleSearch';
import Cover from './ui/Cover';
import { BarButton } from './ui/Bar';
import { BackIcon, ForwardIcon } from './ui/icons';
import { SearchField, useSlash } from './ui/SearchField';
import { useLoad } from '../lib/load';
import { online } from '../lib/online';
import { usePosters } from '../lib/posters';
import { animeSources, findAnime, isAnimeSource } from '../sources/anime';
import { mangaSources } from '../sources/manga';

const sourceName = (source: string) =>
  isAnimeSource(source) ? animeSources[source] : mangaSources[source]?.name;

const canSearch = (source: string) =>
  isAnimeSource(source) || !!mangaSources[source]?.search;

type Suggestion = {
  to: string;
  title: string;
  posterURL: string;
  /** Its author, or type and year */
  note?: string;
};

async function suggest(source: string, term: string): Promise<Suggestion[]> {
  if (isAnimeSource(source)) return findAnime(source, term);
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
  const posterOf = usePosters();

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

  useSlash(input);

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
      <SearchField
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
      />
      <ul
        id="search-suggestions"
        role="listbox"
        aria-label="Suggestions"
        hidden={!expanded}
        className={`absolute inset-x-0 top-full z-40 mt-2 origin-top float rounded-[14px] p-1.5 ${expanded ? 'pop' : ''}`}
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
              className={`flex w-full items-center gap-3 rounded-lg p-2 text-start ${i === active ? 'bg-ink/10' : ''}`}
            >
              <Cover
                src={posterOf(entry.posterURL, entry.to)}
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

export default function TopBar({
  solid,
  trail,
}: {
  solid: boolean;
  /** Whether there is a page to go to on either side */
  trail: { back: boolean; forward: boolean };
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current = pathname.split('/')[1];
  const isOnline = online.use();

  return (
    <header
      // Stops short of the scrollbar, which belongs to the page below.
      className={`absolute left-0 right-[10px] top-0 z-30 flex h-16 items-center justify-between gap-4 px-8 transition-colors duration-200 ${solid ? 'bg-paper' : ''}`}
    >
      <div className="-ms-2.5 flex gap-1">
        <BarButton
          icon={BackIcon}
          label="Back"
          keys="Esc"
          disabled={!trail.back}
          onClick={() => navigate(-1)}
        />
        <BarButton
          icon={ForwardIcon}
          label="Forward"
          keys="Alt + →"
          disabled={!trail.forward}
          onClick={() => navigate(1)}
        />
      </div>
      {/* A site's pages search that site, everything else the library, which is
          also all there is without a connection */}
      <div className="flex items-center gap-2">
        <Bell />
        {canSearch(current) && isOnline && <SearchBox source={current} />}
        {current === 'people' && isOnline && <PeopleSearch />}
        {!((canSearch(current) || current === 'people') && isOnline) && (
          <LibrarySearch />
        )}
      </div>
    </header>
  );
}
