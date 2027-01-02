import {
  MouseEvent,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';
import Position from './continue/Position';
import { FanList } from './profile/Fans';
import TipNotes from './profile/TipNotes';
import Cover from './ui/Cover';
import Dialog from './ui/Dialog';
import { sayUndo } from './ui/Toast';
import { Fan, useFans } from '../lib/circle';
import { Going, usePlaces } from '../lib/continue';
import { useLoad } from '../lib/load';
import { online } from '../lib/online';
import { useRemoved } from '../lib/past';
import { seasonPage, usePosters } from '../lib/posters';
import { safeDecode } from '../lib/text';
import { watchPath } from '../lib/watching';
import { factsOf, movieFacts, toWatch } from '../pages/animerco/Season';
import { factsOf as mangaFacts } from '../pages/manga/Details';
import {
  AnimeInfo,
  AnimeSeason,
  AnimeSeries,
  AnimeSource,
  LatestEpisode,
  aboutEpisode,
  aboutSeries,
  getMovie,
  getSeason,
  getSeries,
  getTitleAbout,
  isAnimeSource,
  isSeasonSource,
  pageOf,
} from '../sources/anime';
import { mangaSources } from '../sources/manga';
import { MangaDetails, MangaEntry, Opening } from '../types';

export type PageOfTitle = { title: string; path: string; coverURL: string };

/** What was clicked: something new on a site, or left in the middle */
type Asked =
  | { episode: LatestEpisode; source: AnimeSource }
  | { entry: MangaEntry; source: string }
  /** A title by its page, wherever that is */
  | {
      title: PageOfTitle;
      /** For one that was recommended */
      putAway?: () => void;
    }
  | { going: Going };

type Action = { to: string; opening: Opening; label: ReactNode };
type Info = AnimeSeason | AnimeSeries | AnimeInfo | MangaDetails;

type Subject = {
  title: string;
  /** The site's own cover, where it is known already */
  coverURL: string;
  /** Under the names their pages use, so those are instant after this */
  key: string;
  load: () => Promise<Info>;
  /** Its page, where it is known already */
  page?: string;
  movie?: boolean;
  /** Of Animerco's, whose seasons have a page and a poster of their own */
  seasonAt?: string;
  action?: Action;
  going?: Going;
};

const isManga = (info: Info): info is MangaDetails => 'chapters' in info;
const isMovie = (path = '') => path.includes('/movies/');

/** `id` is `<source>/<manga>` */
function mangaRequest(id: string, isOnline: boolean) {
  const slash = id.indexOf('/');
  const source = mangaSources[id.slice(0, slash)];
  const manga = id.slice(slash + 1);
  // Without their thousands of chapters; those that are saved have them.
  return source?.about && isOnline
    ? { key: `about:${id}`, load: () => source.about!(manga) }
    : { key: `details:${id}`, load: async () => source.details(manga) };
}

/** Of a title of a site for anime, by its page */
function animeRequest(path: string): Pick<Subject, 'key' | 'load'> {
  const [, source, kind, slug] = path.split('/');
  const name = safeDecode(slug);
  if (kind === 'series') {
    return { key: `about series:${name}`, load: () => aboutSeries(name) };
  }
  if (isSeasonSource(source)) {
    return {
      key: `about:${source}/${name}`,
      load: () =>
        getTitleAbout(source, name, kind === 'movies' ? kind : 'seasons'),
    };
  }
  const key = `details:animerco/${kind}/${name}`;
  if (kind === 'movies') return { key, load: () => getMovie(name) };
  return kind === 'animes'
    ? { key, load: () => getSeries(name) }
    : { key, load: () => getSeason(name) };
}

const seriesFacts = ({ type, studio, aired, seasons }: AnimeSeries) => [
  { label: 'Type', value: type },
  { label: 'Studio', value: studio },
  { label: 'First aired', value: aired },
  { label: 'Seasons', value: String(seasons.length) },
];

/** Where to start with an anime that wasn't yet */
function startOf(
  info: AnimeInfo | AnimeSeason | AnimeSeries,
  page: string,
  opening: Opening,
): Action | undefined {
  const label = isMovie(page) ? 'Watch movie' : 'Start watching';
  if (page.startsWith('/animerco/movies/')) {
    return { to: `/es/movies/${page.split('/')[3]}`, opening, label };
  }
  const first =
    'seasons' in info
      ? info.seasons[0]
      : 'eps' in info && { ...info, path: '' };
  const episode = first && toWatch(first.eps).episode;
  return episode
    ? {
        to: watchPath('', safeDecode(episode.path)),
        opening: {
          ...opening,
          pictureURL: episode.coverURL,
          series:
            'seasons' in info && info.seasons.length > 1
              ? `/animerco/seasons/${info.seasons[0].path}`
              : page,
        },
        label,
      }
    : undefined;
}

function goOn({ kind, to, opening, label, position, caughtUp }: Going): Action {
  const again = kind === 'manga' ? 'Read again' : 'Watch again';
  const verb = position ? 'Continue' : 'Start';
  if (caughtUp) return { to, opening, label: again };
  return {
    to,
    opening,
    label:
      label === 'Movie' ? (
        `${verb} watching`
      ) : (
        <>
          {verb} <bdi>{label}</bdi>
        </>
      ),
  };
}

function subjectOf(asked: Asked, isOnline: boolean): Subject {
  if ('going' in asked) {
    const { going } = asked;
    const { title, key, path, about, kind, opening } = going;
    const shared = {
      title,
      coverURL: opening.coverURL ?? '',
      page: about,
      action: goOn(going),
      going,
    };
    if (kind === 'manga') return { ...shared, ...mangaRequest(key, isOnline) };
    if (key.startsWith('movies/')) {
      const movie = key.slice('movies/'.length);
      return {
        ...shared,
        movie: true,
        key: `details:animerco/movies/${movie}`,
        load: () => getMovie(movie),
      };
    }
    return {
      ...shared,
      movie: isMovie(about),
      seasonAt: key.startsWith('animes/') ? seasonPage(path) : undefined,
      key: `about episode:${path}`,
      load: () => aboutEpisode(path),
    };
  }
  if ('title' in asked) {
    const { title, path, coverURL } = asked.title;
    const [, source, , slug] = path.split('/');
    return {
      title,
      coverURL,
      page: path,
      ...(isAnimeSource(source)
        ? animeRequest(path)
        : mangaRequest(`${source}/${safeDecode(slug)}`, isOnline)),
    };
  }
  if ('entry' in asked) {
    const { entry, source } = asked;
    const id = `${source}/${safeDecode(entry.path)}`;
    return {
      title: entry.title,
      coverURL: entry.posterUrl,
      page: `/${source}/manga/${entry.path}`,
      ...mangaRequest(id, isOnline),
    };
  }
  const { episode, source } = asked;
  const path = safeDecode(episode.path);
  // Shahiid's own are covers, the others' pictures of the episode.
  const known = source === 'shahiid' ? episode.coverURL : '';
  return {
    title: episode.title,
    coverURL: known,
    seasonAt: source === 'animerco' ? seasonPage(path) : undefined,
    key: `about episode:${path}`,
    load: () => aboutEpisode(path),
    action: {
      to: watchPath('', path),
      opening: {
        title: episode.title,
        coverURL: known || undefined,
        pictureURL: known ? undefined : episode.coverURL,
      },
      label: (
        <>
          Watch <bdi>{episode.caption}</bdi>
        </>
      ),
    },
  };
}

function Known({ fans }: { fans: Fan[] }) {
  return (
    fans.length > 0 && (
      <div className="mt-6">
        <FanList fans={fans} />
      </div>
    )
  );
}

function Loading() {
  return (
    <div aria-hidden>
      <div className="flex gap-7">
        <div className="skeleton h-9 w-20" />
        <div className="skeleton h-9 w-20" />
        <div className="skeleton h-9 w-20" />
      </div>
      <div className="mt-6 space-y-3">
        <div className="skeleton h-4" />
        <div className="skeleton h-4" />
        <div className="skeleton h-4" />
        <div className="skeleton h-4 w-2/3" />
      </div>
    </div>
  );
}

function Details({ asked, onClose }: { asked: Asked; onClose: () => void }) {
  const isOnline = online.use();
  const subject = subjectOf(asked, isOnline);
  const { title, key, load, seasonAt, going } = subject;
  const { data, error, retry } = useLoad(key, load);
  const posterOf = usePosters();
  const placeOf = usePlaces();
  const removed = useRemoved();
  const fansOf = useFans();

  const page =
    subject.page ?? (data && 'key' in data ? pageOf(data.key) : undefined);
  const movie = subject.movie ?? isMovie(page);
  const manga =
    'entry' in asked ||
    going?.kind === 'manga' ||
    ('title' in asked && asked.title.path.split('/')[2] === 'manga');
  const own = data?.posterURL || subject.coverURL;
  const poster = page
    ? posterOf(own, ...(seasonAt ? [seasonAt] : []), page)
    : own;

  // Lists may have another name than the title's own page.
  const altTitle = [data?.title, data?.altTitle].find(
    (name) => name && name !== title,
  );

  let facts: { label: string; value?: string }[] = [];
  if (data) {
    if (isManga(data)) facts = mangaFacts(data);
    else if ('seasons' in data) facts = seriesFacts(data);
    else if (movie) facts = movieFacts(data);
    else if ('eps' in data) facts = factsOf(data);
  }

  const fans = fansOf(
    page ?? ('source' in asked ? `/${asked.source}` : ''),
    title,
    data?.title,
    data?.altTitle,
  );

  let { action } = subject;
  if ('episode' in asked && action) {
    action = {
      ...action,
      label: movie ? 'Watch movie' : action.label,
      opening: {
        ...action.opening,
        coverURL: own || undefined,
        series: page,
      },
    };
  }
  if (('entry' in asked || 'title' in asked) && page) {
    const [, source, , slug] = page.split('/');
    const place = placeOf({ title, posterURL: own, path: page });
    // `about` has only the newest of them, so not the one to start with.
    const whole = data && isManga(data) && !mangaSources[source]?.about;
    const first = whole ? data.chapters.at(-1) : undefined;
    if (place) action = goOn(place);
    else if (first) {
      action = {
        to: `/${source}/read/${slug}/${first.path}`,
        opening: { title, coverURL: own },
        label: 'Start reading',
      };
    } else if (data && !isManga(data)) {
      action = startOf(data, page, { title, coverURL: own });
    }
  }

  let remove: { label: string; run: () => void } | undefined;
  const past =
    going ?? (page && placeOf({ title, posterURL: own, path: page }));
  if ('title' in asked && asked.putAway) {
    remove = { label: 'Not for me', run: asked.putAway };
  } else if (past && !removed.has(past.key)) {
    remove = {
      label: 'Remove from history',
      run: () => sayUndo('Removed from your history', past.remove()),
    };
  }

  let pageLabel = manga ? 'All chapters' : 'All episodes';
  if (movie) pageLabel = 'About this movie';

  return (
    <>
      <div className="flex gap-6">
        {poster || error ? (
          <Cover
            src={poster}
            title={title}
            eager
            className="aspect-[2/3] w-44 self-start !rounded-lg"
          />
        ) : (
          <div
            aria-hidden
            className="skeleton aspect-[2/3] w-44 shrink-0 self-start !rounded-lg"
          />
        )}
        <div className="min-h-[264px] min-w-0 flex-1" aria-busy={!data}>
          {!data && !error && <Loading />}
          {error && (
            <div className="text-muted">
              <p className="leading-7">
                The details couldn&apos;t be loaded.
                {!manga && action && ' It may still play.'}
              </p>
              <button
                type="button"
                onClick={retry}
                className="btn mt-3 bg-ink/10 text-ink hover:bg-ink/20"
              >
                Try again
              </button>
            </div>
          )}
          {data && (
            <>
              {altTitle && (
                <bdi className="-mt-1 mb-4 block truncate text-muted">
                  {altTitle}
                </bdi>
              )}
              <dl className="flex flex-wrap gap-x-7 gap-y-3 text-[15px]">
                {facts
                  .filter(({ value }) => value)
                  .map(({ label, value }) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-[13px] text-muted">{label}</dt>
                      <dd className="font-semibold">
                        <bdi>{value}</bdi>
                      </dd>
                    </div>
                  ))}
              </dl>
              <p
                dir="auto"
                className="mt-5 max-h-40 overflow-y-auto overscroll-contain whitespace-pre-line pe-2 text-[15px] leading-7 text-ink/85"
              >
                {data.description || 'No description available.'}
              </p>
              {data.genres.length > 0 && (
                <p className="mt-4 text-sm leading-6 text-muted">
                  <bdi>{data.genres.join(', ')}</bdi>
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {page && <TipNotes path={page} className="mt-6" />}
      <Known fans={fans} />

      {going?.position && (
        <div className="mt-6">
          <Position item={going} />
        </div>
      )}
      <div className="mt-6 flex justify-end gap-3">
        {remove && (
          <button
            type="button"
            onClick={() => {
              remove.run();
              onClose();
            }}
            className="btn -ms-3 me-auto px-3 text-muted hover:text-ink"
          >
            {remove.label}
          </button>
        )}
        {page && (
          <Link
            to={page}
            className={`btn ${action ? 'bg-ink/10 hover:bg-ink/20' : 'btn-primary min-w-40'}`}
          >
            {pageLabel}
          </Link>
        )}
        {action && (
          <Link
            to={action.to}
            state={action.opening}
            className="btn btn-primary min-w-40"
          >
            <span className="truncate">{action.label}</span>
          </Link>
        )}
      </div>
    </>
  );
}

const titleOf = (asked: Asked) => {
  if ('going' in asked) return asked.going.title;
  if ('title' in asked) return asked.title.title;
  return 'entry' in asked ? asked.entry.title : asked.episode.title;
};

function DetailsDialog({
  asked,
  onClose,
}: {
  /** Null closes it */
  asked: Asked | null;
  onClose: () => void;
}) {
  // It stays while it fades out.
  const [shown, setShown] = useState(asked);
  const count = useRef(0);
  useEffect(() => {
    if (!asked) return;
    count.current += 1;
    setShown(asked);
  }, [asked]);
  if (!shown) return null;
  return (
    <Dialog
      key={count.current}
      open={!!asked && asked === shown}
      onClose={onClose}
      title={titleOf(shown)}
      wide
    >
      <Details asked={shown} onClose={onClose} />
    </Dialog>
  );
}

/**
 * What something is about, without leaving the list it is in: opens with a
 * right click, or from the button on its card. `details` has to be on the page.
 */
export default function useDetails() {
  const [asked, setAsked] = useState<Asked | null>(null);
  const close = useCallback(() => setAsked(null), []);
  const ask = (e: MouseEvent, about: Asked) => {
    e.preventDefault();
    setAsked(about);
  };
  return { ask, details: <DetailsDialog asked={asked} onClose={close} /> };
}
