import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCategoryNames } from './categories/useSort';
import Cover from './ui/Cover';
import { SearchField, useSlash } from './ui/SearchField';
import { hasCloud } from '../lib/cloud';
import { useCovers } from '../lib/continue';
import { useLoad } from '../lib/load';
import { online } from '../lib/online';
import { usePosters } from '../lib/posters';
import {
  EVERYWHERE,
  FAVORITES,
  LIBRARY,
  PEOPLE,
  Scope,
  categoryScope,
  matches,
  readCommand,
  scopeAt,
  sourceScope,
} from '../lib/search';
import { library } from '../lib/store';
import { canSearch, findOn, nameOfSource } from '../sources/find';
import { sourceGroups, useSourceGroups } from '../sources/shown';

function useDebounced<T>(value: T, delay: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

const MAX_SUGGESTIONS = 6;
const MIN_LETTERS = 2;

type Line = {
  key: string;
  title: string;
  note?: string;
  posterURL?: string;
  choose: () => void;
};

/** Where one can search: without a connection only what is here */
function useScopes(current: string) {
  const isOnline = online.use();
  const names = useCategoryNames();
  const groups = useSourceGroups();
  return useMemo(() => {
    const categories = names.map(categoryScope);
    if (!isOnline) return [LIBRARY, FAVORITES, ...categories];
    const sources = groups.flatMap(({ kind, sources: all }) =>
      all.map(({ id, name }) => sourceScope(id, name, kind)),
    );
    // One that was turned off can still be open.
    const isListed = sources.some(({ id }) => id === current);
    const kind = sourceGroups.find((group) =>
      group.sources.some(({ id }) => id === current),
    )?.kind;
    return [
      EVERYWHERE,
      LIBRARY,
      FAVORITES,
      ...sources,
      ...(!isListed && canSearch(current)
        ? [sourceScope(current, nameOfSource(current), kind ?? 'Manga')]
        : []),
      ...categories,
      ...(hasCloud ? [PEOPLE] : []),
    ];
    // `groups` is a new list every time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, names.join('\n'), JSON.stringify(groups), current]);
}

/**
 * The search in the top bar. It looks where one is: a source's pages search
 * that source, a category's the category, the others the library. The button
 * before it says where, and `/` in it goes elsewhere ("/3asq solo leveling").
 */
export default function SearchBox() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const scopes = useScopes(pathname.split('/')[1]);
  const isOnline = online.use();

  /** Chosen here, until another page opens */
  const [chosen, setChosen] = useState<Scope | null>(null);
  /** What is typed after a `/`, with it */
  const [command, setCommand] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  useSlash(input);

  const scope = chosen ?? scopeAt(pathname, scopes);
  // The app's own pages keep it in their address, so it is still there coming
  // back from a title.
  const params = new URLSearchParams(search);
  const isHere = pathname === scope.to;
  const kept = isHere ? (params.get('q') ?? '') : '';
  const query = scope.own ? kept : typed;

  // The own pages change their address with every letter.
  const asked = scopeAt(pathname, scopes).own ? '' : search;
  useEffect(() => {
    const found = /(?:^|\/)search\/?$/.test(pathname);
    setTyped(found ? (new URLSearchParams(asked).get('q') ?? '') : '');
    setOpen(false);
  }, [pathname, asked]);
  useEffect(() => {
    setChosen(null);
    setCommand(null);
  }, [pathname]);

  const filter = (at: Scope, text: string) => {
    const here = pathname === at.to;
    const next = new URLSearchParams(here ? search : '');
    if (text) next.set('q', text);
    else next.delete('q');
    navigate(`${at.to}?${next}`, { replace: here });
  };

  const goTo = (path: string) => {
    setOpen(false);
    setCommand(null);
    input.current?.blur();
    navigate(path);
  };

  const pick = (next: Scope, text = query) => {
    setCommand(null);
    setActive(-1);
    input.current?.focus();
    if (next.own) {
      setChosen(null);
      setOpen(false);
      if (pathname !== next.to || text !== kept) filter(next, text);
      return;
    }
    setChosen(next);
    setTyped(text);
    setOpen(true);
  };

  const type = (text: string) => {
    setOpen(true);
    if (command !== null || (text.startsWith('/') && !query)) {
      if (!text.startsWith('/')) {
        // Its slash was deleted.
        setCommand(null);
        return;
      }
      const said = readCommand(text, scopes);
      if (said.scope) pick(said.scope, said.query);
      else setCommand(text);
    } else if (scope.own) filter(scope, text);
    else setTyped(text);
  };

  const term = useDebounced(query.trim(), 300);
  const isEverywhere = scope.id === EVERYWHERE.id;
  const asks =
    open && isOnline && !scope.own && !isEverywhere && command === null;
  const { data } = useLoad(
    asks && term.length >= MIN_LETTERS ? `suggest:${scope.id}:${term}` : null,
    () => findOn(scope.id, term),
  );
  const series = library.use();
  const coverOf = useCovers();
  const posterOf = usePosters();

  const everywhere = (text: string) =>
    goTo(`${EVERYWHERE.to}?q=${encodeURIComponent(text)}`);

  const lines = ((): Line[] => {
    if (!open) return [];
    if (command !== null) {
      return readCommand(command, scopes).options.map((option) => ({
        key: option.id,
        title: option.name,
        note: option.note,
        choose: () => pick(option),
      }));
    }
    const text = query.trim();
    if (text.length < MIN_LETTERS) return [];
    const found = isEverywhere
      ? series
          .filter(({ title }) => matches(title, text))
          .map((item) => ({
            to: item.path,
            title: item.title,
            posterURL: coverOf(item),
            note: 'In your library',
          }))
      : ((asks && data) || []).map((entry) => ({
          ...entry,
          posterURL: posterOf(entry.posterURL, entry.to),
        }));
    const last = isOnline && scope.id !== PEOPLE.id && !isEverywhere;
    return [
      ...found.slice(0, MAX_SUGGESTIONS).map((entry) => ({
        key: entry.to,
        title: entry.title,
        note: entry.note,
        posterURL: entry.posterURL,
        choose: () => goTo(entry.to),
      })),
      ...(last
        ? [
            {
              key: 'everywhere',
              title: `Search everywhere for “${text}”`,
              choose: () => everywhere(text),
            },
          ]
        : []),
    ];
  })();
  const expanded = lines.length > 0;
  const list = useRef<HTMLUListElement>(null);

  // The first of what a command could be is what Enter takes.
  useEffect(() => setActive(command === null ? -1 : 0), [term, command]);
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = query.trim();
    if (expanded && active >= 0) {
      lines[active]?.choose();
    } else if (command === null && text && !scope.own) {
      if (isEverywhere) everywhere(text);
      else goTo(`${scope.to}/search?q=${encodeURIComponent(text)}`);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      // Otherwise Escape also leaves the page.
      e.preventDefault();
      e.stopPropagation();
      if (command !== null) setCommand(null);
      else if (scope.own && query) filter(scope, '');
      else if (expanded) setOpen(false);
      else if (chosen) setChosen(null);
      else input.current?.blur();
    } else if (e.key === 'Tab' && command !== null && lines[active]) {
      e.preventDefault();
      lines[active].choose();
    } else if (e.key === 'Backspace' && chosen && !typed && command === null) {
      setChosen(null);
    } else if (expanded && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const slots = lines.length + 1;
      // -1 is the text field itself
      setActive((i) => ((i + 1 + step + slots) % slots) - 1);
    }
  };

  const label = isEverywhere ? 'Search everywhere' : `Search ${scope.name}`;
  const isChoosing = open && command !== null;

  return (
    <form
      role="search"
      data-tour="search"
      onSubmit={submit}
      className="relative w-80 transition-[width] duration-200 ease-out focus-within:w-[440px]"
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setOpen(false);
        setCommand(null);
      }}
    >
      <SearchField
        ref={input}
        role="combobox"
        aria-label={label}
        aria-expanded={expanded}
        aria-controls="search-suggestions"
        aria-autocomplete="list"
        aria-activedescendant={
          expanded && active >= 0 ? `suggestion-${active}` : undefined
        }
        placeholder="Search, or type /"
        value={command ?? query}
        onFocus={() => setOpen(true)}
        onChange={(e) => type(e.target.value)}
        onKeyDown={onKeyDown}
        onClear={() => {
          if (command !== null) setCommand(null);
          else if (scope.own) filter(scope, '');
          else setTyped('');
          input.current?.focus();
        }}
        start={
          <button
            type="button"
            data-menu
            data-tour="scope"
            aria-label={`Searches ${scope.name}. Search elsewhere`}
            title="Search elsewhere (/)"
            aria-expanded={isChoosing}
            // The field keeps the focus, so what is open stays.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setCommand(isChoosing ? null : '/');
              setOpen(true);
              input.current?.focus();
            }}
            className="h-10 max-w-36 shrink-0 truncate rounded-s-lg border border-e-0 border-control/70 bg-line/80 px-3 text-sm font-medium transition-colors duration-150 hover:bg-line"
          >
            <bdi>{scope.name}</bdi>
          </button>
        }
      />
      <ul
        ref={list}
        id="search-suggestions"
        role="listbox"
        aria-label={isChoosing ? 'Where to search' : 'Suggestions'}
        hidden={!expanded}
        className={`absolute inset-x-0 top-full z-40 mt-2 max-h-[min(520px,calc(100vh-88px))] origin-top overflow-y-auto overscroll-contain float rounded-[14px] p-1.5 ${expanded ? 'pop' : ''}`}
      >
        {lines.map(({ key, title, note, posterURL, choose }, i) => (
          <li
            key={key}
            id={`suggestion-${i}`}
            role="option"
            aria-selected={i === active}
          >
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => setActive(i)}
              onClick={choose}
              className={`flex w-full items-center gap-3 rounded-lg p-2 text-start ${posterURL === undefined ? 'min-h-10 px-3' : ''} ${i === active ? 'bg-ink/10' : ''}`}
            >
              {posterURL === undefined ? (
                <>
                  <bdi className="min-w-0 flex-1 truncate text-[15px] font-medium">
                    {title}
                  </bdi>
                  {note && (
                    <span className="shrink-0 text-sm text-muted">{note}</span>
                  )}
                </>
              ) : (
                <>
                  <Cover
                    src={posterURL}
                    title={title}
                    eager
                    className="h-14 w-10 !rounded"
                  />
                  <span className="min-w-0 flex-1">
                    <bdi className="block truncate font-medium">{title}</bdi>
                    {note && (
                      <bdi className="block truncate text-sm text-muted">
                        {note}
                      </bdi>
                    )}
                  </span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
    </form>
  );
}
