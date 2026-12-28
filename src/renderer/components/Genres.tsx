import { ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AnimeGrid, { AnimeGridSkeleton } from './anime/AnimeGrid';
import { EntryGrid, EntryGridSkeleton } from './manga/EntryCard';
import Pagination from './ui/Pagination';
import { LoadError, Message } from './ui/States';
import usePages from '../lib/pages';
import {
  AnimeResult,
  AnimeSource,
  animeSources,
  getGenre,
  isAnimeSource,
} from '../sources/anime';
import { genreOrder, genresOf, siteGenre } from '../sources/genres';
import { mangaSources } from '../sources/manga';
import { useSections } from '../sources/shown';
import { MangaEntry } from '../types';

const PLACEHOLDERS = 18;

function Chip({
  label,
  on,
  hidden = false,
  onClick,
}: {
  label: string;
  on: boolean;
  /** Cut off, so it can't be reached with the keyboard either */
  hidden?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-chip
      aria-pressed={on}
      onClick={onClick}
      className={`h-10 shrink-0 rounded-lg px-4 text-sm font-medium transition-colors duration-150 ${on ? 'bg-ink text-paper' : 'bg-surface text-muted hover:text-ink'} ${hidden ? 'invisible' : ''}`}
    >
      {label}
    </button>
  );
}

/** One line of them, and the others on request */
function Chips({
  genres,
  genre,
  onPick,
}: {
  genres: string[];
  genre: string;
  /** Empty for all */
  onPick: (genre: string) => void;
}) {
  const line = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(Infinity);
  // One that is chosen has to be in sight.
  const [open, setOpen] = useState<boolean>();
  const chosen = genres.indexOf(genre) + 1;
  const all = open ?? chosen >= fits;

  useLayoutEffect(() => {
    const el = line.current;
    if (!el) return undefined;
    const measure = () => {
      const chips = [...el.querySelectorAll<HTMLElement>('[data-chip]')];
      const next = chips.findIndex(
        ({ offsetTop }) => offsetTop > chips[0].offsetTop,
      );
      setFits(next < 0 ? Infinity : next);
    };
    measure();
    // The widths change with the window, and when the font arrives.
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div data-tour="genres" className="mb-8 flex items-start gap-2">
      <div
        ref={line}
        role="group"
        aria-label="Genres"
        className={`flex min-w-0 flex-1 flex-wrap gap-2 ${all ? '' : 'h-10 overflow-hidden'}`}
      >
        <Chip label="All" on={!genre} onClick={() => onPick('')} />
        {genres.map((name, i) => (
          <Chip
            key={name}
            label={name}
            on={name === genre}
            hidden={!all && i + 1 >= fits}
            onClick={() => onPick(name === genre ? '' : name)}
          />
        ))}
      </div>
      {fits < Infinity && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setOpen(!all)}
          className="btn btn-quiet h-10 shrink-0"
        >
          {all ? 'Fewer genres' : 'More genres'}
        </button>
      )}
    </div>
  );
}

/** Mount with a `key` per source and genre */
function InGenre({ source, genre }: { source: string; genre: string }) {
  const anime = isAnimeSource(source);
  const name = anime ? animeSources[source] : mangaSources[source].name;
  const { section, page, last, shown, waiting, error, retry, turnTo } =
    usePages<AnimeResult | MangaEntry>(`genre:${source}/${genre}`, (n) =>
      anime
        ? getGenre(source as AnimeSource, genre, n)
        : mangaSources[source].genre!(siteGenre(source, genre), n),
    );
  const Skeleton = anime ? AnimeGridSkeleton : EntryGridSkeleton;

  let list = null;
  if (shown?.entries.length === 0) {
    list = (
      <Message title={page > 1 ? 'That was all' : `Nothing in ${genre}`}>
        {page > 1
          ? `Go back to an earlier page of ${name}.`
          : `Try another one, or search ${name}.`}
      </Message>
    );
  } else if (shown) {
    list = anime ? (
      <AnimeGrid entries={shown.entries as AnimeResult[]} />
    ) : (
      <EntryGrid
        key={shown.page}
        entries={shown.entries as MangaEntry[]}
        source={source}
        animate={shown.animate}
      />
    );
  }

  return (
    <section ref={section} aria-label={genre} className="scroll-mt-16 pt-2">
      <div className="mb-4 flex items-baseline gap-4">
        <h2 className="font-heading text-2xl font-semibold">{genre}</h2>
        <span className="text-sm text-muted">{genreOrder(source)}</span>
      </div>
      {error && <LoadError source={name} retry={retry} />}
      {!error && !shown && <Skeleton count={PLACEHOLDERS} />}
      {!error && list && (
        <div
          aria-busy={waiting}
          className={`transition-opacity duration-200 ${waiting ? 'pointer-events-none opacity-40' : ''}`}
        >
          {list}
        </div>
      )}
      {(shown || page > 1) && last !== 1 && (
        <Pagination page={page} last={last} onChange={turnTo} />
      )}
    </section>
  );
}

/**
 * On a source's page: its genres, and under them the titles of the one that is
 * chosen, instead of what is new (`children`). It is in the route's `?genre=`.
 */
export default function Genres({
  source,
  children,
}: {
  source: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { has } = useSections();
  const { pathname, search } = useLocation();
  const genres = genresOf(source);
  const wanted = new URLSearchParams(search).get('genre') ?? '';
  const genre = genres.includes(wanted) ? wanted : '';

  const pick = (name: string) =>
    navigate(
      name ? `${pathname}?${new URLSearchParams({ genre: name })}` : pathname,
      { state: { keepScroll: true } },
    );

  return (
    <>
      {/* What was chosen can always be left again. */}
      {genres.length > 0 && (has('genres') || genre) && (
        <Chips genres={genres} genre={genre} onPick={pick} />
      )}
      {genre ? (
        <InGenre key={`${source}/${genre}`} source={source} genre={genre} />
      ) : (
        has('latest') && children
      )}
    </>
  );
}
