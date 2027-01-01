import { ReactNode, useEffect, useState } from 'react';
import { useNavigationType } from 'react-router-dom';
import About from './About';
import RelatedWorks from './RelatedWorks';
import { FanList } from './profile/Fans';
import RecommendButton from './profile/RecommendButton';
import TipNotes from './profile/TipNotes';
import HeartButton from './HeartButton';
import { changePoster } from './PosterDialog';
import { pickCategories } from './categories/dialogs';
import Cover from './ui/Cover';
import { AniListLogo } from './ui/icons';
import { say, sayUndo } from './ui/Toast';
import { useFans } from '../lib/circle';
import useDiscord from '../lib/discord';
import { syncFavorite } from '../lib/favorites';
import { adopt } from '../lib/given';
import { crossOriginOf, sourcesOf } from '../lib/pictures';
import { usePosters } from '../lib/posters';
import { numberAt } from '../lib/related';
import { SeriesItem, given, library } from '../lib/store';
import { animeSources, isAnimeSource } from '../sources/anime';
import { isNovel, mangaSources } from '../sources/manga';

function LibraryButtons({
  item,
  primary,
}: {
  item: SeriesItem;
  primary: boolean;
}) {
  const kept = library.use().find((entry) => entry.path === item.path);

  const add = () => {
    library.update((list) => [...list, item]);
    say('Added to your library', {
      label: 'Add to category',
      run: () => pickCategories(item),
    });
  };
  const remove = (entry: SeriesItem) => {
    library.update((list) => list.filter(({ path }) => path !== entry.path));
    // Its categories come back with it.
    sayUndo('Removed from your library', () =>
      library.update((list) =>
        list.some(({ path }) => path === entry.path) ? list : [...list, entry],
      ),
    );
  };

  if (!kept) {
    return (
      <button
        type="button"
        data-tour="library-buttons"
        onClick={add}
        className={`btn ${primary ? 'btn-primary' : 'btn-quiet'} min-w-44`}
      >
        Add to library
      </button>
    );
  }
  const names = kept.categories ?? [];
  return (
    <>
      <button
        type="button"
        data-tour="library-buttons"
        onClick={() => remove(kept)}
        className="group btn btn-quiet min-w-44"
      >
        {/* Says what a click does once it is pointed at */}
        <span className="group-hover:hidden group-focus-visible:hidden">
          In library
        </span>
        <span className="hidden group-hover:inline group-focus-visible:inline">
          Remove
        </span>
      </button>
      <button
        type="button"
        title={names.join(', ')}
        onClick={() => pickCategories(kept)}
        className="btn btn-quiet max-w-72"
      >
        <bdi className="truncate">
          {names.length ? names.join(', ') : 'Add to category'}
        </bdi>
      </button>
    </>
  );
}

export type Fact = { label: string; value?: string };

type TitlePageProps = {
  item: SeriesItem;
  /** Other pages that show the same title */
  alsoAt?: string[];
  bannerURL?: string;
  altTitle?: string;
  /** Shown under the title; the ones without a value are left out */
  facts: Fact[];
  tags: string[];
  description: string;
  /** Its page on AniList, if it is known there */
  anilistURL?: string;
  /** The main thing to do here, before the library button */
  action?: ReactNode;
  /** Under what it is about */
  aside?: ReactNode;
  children: ReactNode;
};

/** Wide artwork across the top, or the cover blurred when there is none */
export function Banner({
  src: wanted,
  poster,
}: {
  src?: string;
  poster: string;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const left = (urls?: string) =>
    sourcesOf(urls).find((url) => !failed.includes(url));
  // Another size of it, or else the cover
  const src = left(wanted);
  const shown = src ?? left(poster);
  const [loaded, setLoaded] = useState(false);
  return (
    <div
      aria-hidden
      className="relative h-60 overflow-hidden bg-surface xl:h-[304px]"
    >
      {shown && (
        <img
          crossOrigin={crossOriginOf(shown)}
          src={shown}
          alt=""
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed((all) => [...all, shown])}
          className={`h-full w-full object-cover transition-opacity duration-500 ease-out ${src ? '' : 'scale-125 blur-2xl'} ${loaded ? '' : 'opacity-0'}`}
        />
      )}
      {/* Only as deep as the top bar, which has to stay readable */}
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/80 to-transparent" />
    </div>
  );
}

/** The page of one series: its cover, facts and whatever it lists below */
export default function TitlePage({
  item,
  alsoAt = [],
  bannerURL,
  altTitle,
  facts,
  tags,
  description,
  anilistURL,
  action,
  aside,
  children,
}: TitlePageProps) {
  const paths = [item.path, ...alsoAt];
  const poster = usePosters()(item.posterURL, ...paths);
  const [, source, kind] = item.path.split('/');
  const type = kind === 'movies' ? 'Movie' : 'Anime';
  const site = mangaSources[source]?.name ?? source;
  useDiscord({
    kind: 'browsing',
    title: item.title,
    label:
      kind === 'manga'
        ? `${isNovel(source) ? 'Novel' : 'Manga'} on ${site.replace(/ novels$/, '')}`
        : `${type} on ${isAnimeSource(source) ? animeSources[source] : source}`,
    coverURL: poster,
    path: item.path,
  });
  const known = { ...item, anilistURL };
  const relatedTo = numberAt(anilistURL);
  const fans = useFans()(item.path, item.title, altTitle);
  const there = given.use();
  useEffect(() => {
    syncFavorite(known, paths);
    adopt(known);
    // These are new objects every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.path, item.title, item.posterURL, anilistURL, there]);
  // Going back should feel like the page never left.
  const enter = useNavigationType() === 'POP' ? '' : 'rise-in';

  return (
    <div className="-mt-16 pb-20">
      <Banner src={bannerURL} poster={poster} />
      <div className="mx-auto max-w-[1240px] px-8">
        <header className="flex gap-8">
          <div
            data-tour="poster"
            className={`group relative -mt-24 shrink-0 self-start xl:-mt-32 ${enter}`}
          >
            <Cover
              src={poster}
              title={item.title}
              eager
              className="h-[285px] w-[190px] !rounded-lg ring-4 ring-paper xl:h-[360px] xl:w-60"
            />
            <div className="motion-move pointer-events-none absolute inset-x-0 bottom-0 translate-y-3 rounded-b-lg bg-gradient-to-t from-black/90 to-transparent p-2 pt-14 opacity-0 transition-[transform,opacity] duration-200 ease-out group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100">
              <button
                type="button"
                data-tour="change-poster"
                onClick={() =>
                  changePoster({
                    title: item.title,
                    own: item.posterURL,
                    paths,
                  })
                }
                className="btn btn-primary pointer-events-auto h-10 w-full"
              >
                Change poster
              </button>
            </div>
          </div>
          <div
            className={`min-w-0 flex-1 pt-6 ${enter}`}
            style={{ animationDelay: '60ms' }}
          >
            <h1
              className={`line-clamp-3 pb-1.5 font-bold leading-[1.1] tracking-[-0.02em] [overflow-wrap:anywhere] ${item.title.length > 36 ? 'text-3xl' : 'text-4xl xl:text-5xl'}`}
            >
              <bdi>{item.title}</bdi>
            </h1>
            {altTitle && (
              <p className="mt-0.5 truncate text-lg text-muted">
                <bdi>{altTitle}</bdi>
              </p>
            )}
            <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
              {facts.map(
                ({ label, value }) =>
                  value && (
                    <div key={label} className="min-w-0">
                      <dt className="text-sm text-muted">{label}</dt>
                      <dd className="font-semibold">
                        <bdi>{value}</bdi>
                      </dd>
                    </div>
                  ),
              )}
            </dl>
            <div className="mt-6 flex flex-wrap gap-3">
              {action}
              <LibraryButtons item={item} primary={!action} />
              <RecommendButton item={item} />
              <HeartButton item={known} paths={paths} />
              {anilistURL && (
                <a
                  href={anilistURL}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open on AniList"
                  title="Open on AniList"
                  className="btn btn-quiet btn-icon"
                >
                  <AniListLogo aria-hidden className="h-5 w-5" />
                </a>
              )}
            </div>
            <TipNotes path={item.path} className="mt-6" />
            {fans.length > 0 && (
              <div className="mt-6">
                <FanList fans={fans} />
              </div>
            )}
          </div>
        </header>

        <div className="mt-10 grid items-start gap-x-14 gap-y-10 xl:mt-12 xl:grid-cols-[minmax(0,1fr)_300px]">
          {/* Stays beside a long list; on its own it scrolls if it must. */}
          <div className="min-w-0 xl:sticky xl:top-4 xl:order-2 xl:max-h-[calc(100vh-96px)] xl:-mx-2 xl:overflow-y-auto xl:overscroll-contain xl:px-2">
            <About description={description} tags={tags} />
            {aside}
            {relatedTo && (
              <RelatedWorks key={relatedTo} id={relatedTo} source={source} />
            )}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export function TitlePageSkeleton() {
  return (
    <div aria-hidden className="-mt-16">
      <div className="h-60 bg-surface xl:h-[304px]" />
      <div className="mx-auto max-w-[1240px] px-8">
        <div className="flex gap-8">
          <div className="relative -mt-24 h-[285px] w-[190px] shrink-0 rounded-lg bg-line ring-4 ring-paper xl:-mt-32 xl:h-[360px] xl:w-60" />
          <div className="flex-1 pt-6">
            <div className="skeleton h-11 w-1/2" />
            <div className="skeleton mt-8 h-9 w-1/3" />
            <div className="skeleton mt-6 h-11 w-72" />
          </div>
        </div>
        <div className="mt-10 grid gap-x-14 gap-y-10 xl:mt-12 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-3 xl:order-2">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="skeleton h-4 last:w-2/3" />
            ))}
          </div>
          <div>
            <div className="skeleton mb-6 h-8 w-40" />
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="border-b border-line py-5">
                <div className="skeleton h-4 w-1/3" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
