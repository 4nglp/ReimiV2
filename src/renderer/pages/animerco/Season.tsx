import { useEffect } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import EpisodeCardSkeleton from '../../components/anime/EpisodeCardSkeleton';
import Episodes from '../../components/anime/Episodes';
import { useMoveFrom } from '../../components/MoveDialog';
import NextSeason from '../../components/NextSeason';
import ReadOn from '../../components/ReadOn';
import useReadOn from '../../components/useReadOn';
import useSequel from '../../components/useSequel';
import TitlePage, { Fact, TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError } from '../../components/ui/States';
import { Ep } from '../../ext/animerco/types';
import { anilistPage } from '../../lib/anilist';
import { nextEpisode } from '../../lib/anilistAnime';
import { catchUpAnime } from '../../lib/catchUp';
import { touring } from '../../lib/guide';
import { usePartFans } from '../../lib/circle';
import { useLoad } from '../../lib/load';
import { markEpisodes, syncEpisodes } from '../../lib/marks';
import { Watching, watching } from '../../lib/store';
import { episodeLabel, safeDecode } from '../../lib/text';
import { playTime, resumeTime, upNext, watchPath } from '../../lib/watching';
import {
  AnimeInfo,
  AnimeSeason,
  SeasonKind,
  SeasonSource,
  animeSources,
  getSeason,
  getTitle,
  getTitleAbout,
  pageOf,
} from '../../sources/anime';
import { Opening } from '../../types';

export const factsOf = (season: AnimeSeason): Fact[] => [
  { label: 'AniList score', value: season.score },
  { label: 'Type', value: season.type },
  { label: 'Studio', value: season.studio },
  { label: 'Status', value: season.status },
  { label: 'Aired', value: season.aired },
  {
    label: 'Total episodes',
    // Said by the list already once they are all out
    value: season.episodes === String(season.eps.length) ? '' : season.episodes,
  },
  { label: 'Next episode', value: nextEpisode(season.next) },
];

export const movieFacts = (movie: AnimeInfo): Fact[] => [
  { label: 'AniList score', value: movie.score },
  { label: 'Type', value: 'Movie' },
  { label: 'Studio', value: movie.studio },
  { label: 'Released', value: movie.aired },
  // AniList has some films only as the season they were cut into.
  { label: 'Length', value: movie.type === 'TV' ? '' : movie.length },
];

/** The episode to go on with, and whether that is really going on */
export function toWatch(eps: AnimeSeason['eps'], saved?: Watching) {
  const keys = eps.map(({ path }) => safeDecode(path));
  const next = saved ? keys.indexOf(upNext(saved).path) : -1;
  const watched = new Set(saved?.watched);
  if (next >= 0 && !watched.has(keys[next])) {
    return { episode: eps[next], going: true };
  }
  // New ones may have come out since the last was watched.
  const last = keys.reduce((at, key, i) => (watched.has(key) ? i : at), -1);
  return last >= 0 && eps[last + 1]
    ? { episode: eps[last + 1], going: true }
    : { episode: eps[0], going: false };
}

export function WatchButton({
  episode,
  going,
  season = '',
  movie = false,
  quiet = false,
  title,
  coverURL,
  series,
}: {
  episode: Ep;
  going: boolean;
  /** Said too where there are several */
  season?: string;
  movie?: boolean;
  /** Beside something that matters more */
  quiet?: boolean;
  title: string;
  coverURL: string;
  /** The page this is on */
  series: string;
}) {
  const time = movie ? resumeTime(safeDecode(episode.path)) : 0;
  const start = movie ? 'Watch movie' : 'Start watching';
  return (
    <Link
      to={watchPath('', safeDecode(episode.path))}
      state={
        {
          title,
          coverURL,
          pictureURL: episode.coverURL,
          series,
        } satisfies Opening
      }
      data-tour="start"
      className={`btn ${quiet ? 'btn-quiet' : 'btn-primary'}`}
    >
      {movie && time > 0 && `Continue from ${playTime(time)}`}
      {going && !movie ? (
        <span>
          Continue {season && `${season}, `}
          <bdi>{episodeLabel(episode.title)}</bdi>
        </span>
      ) : (
        !time && start
      )}
    </Link>
  );
}

function EpisodesSkeleton() {
  return (
    <section aria-label="Loading episodes" className="min-w-0">
      <h2 className="mb-5 flex min-h-11 items-center text-2xl font-bold">
        Loading episodes
      </h2>
      <div className="grid grid-cols-2 gap-x-5 gap-y-7 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <EpisodeCardSkeleton key={i} wide />
        ))}
      </div>
    </section>
  );
}

/** Without a `source`, one of Animerco's seasons */
export function SeasonPage({
  path,
  source,
  kind = 'seasons',
}: {
  path: string;
  source?: SeasonSource;
  kind?: SeasonKind;
}) {
  const { pathname } = useLocation();
  const all = watching.use();
  const move = useMoveFrom(pathname);
  const { data, error, retry } = useLoad(
    `details:${source ?? 'animerco'}/${kind}/${path}`,
    () => (source ? getTitle(source, path, kind) : getSeason(path)),
  );

  // Hundreds of episodes take a while; the rest needn't wait for them.
  const about = useLoad(
    source && kind === 'seasons' && !data ? `about:${source}/${path}` : null,
    () => getTitleAbout(source!, path, 'seasons'),
  );

  const key = data?.key ?? '';
  const readOn = useReadOn(data?.id, data?.eps.length ?? 0);
  const nextSeason = useSequel(data?.id, source ?? 'animerco');
  const fansAt = usePartFans(safeDecode(pathname), data?.title, data?.altTitle);
  // Episodes that came out since, and gaps from before
  useEffect(() => {
    if (!data) return;
    syncEpisodes(key, data);
    if (!touring.get()) catchUpAnime(key, data);
  }, [key, data]);

  if (error) {
    return (
      <div className="px-8">
        <LoadError
          source={animeSources[source ?? 'animerco']}
          retry={retry}
          move={move}
        />
      </div>
    );
  }
  // A film in parts has a list of them, which search can't know.
  if (source && data && !key.startsWith(`${source}/${kind}/`)) {
    return <Navigate to={pageOf(key)} replace />;
  }
  const shown = data ?? about.data;
  if (!shown) return <TitlePageSkeleton />;

  const saved = all[key];
  const { episode, going } = toWatch(shown.eps, saved);
  const watched = new Set(saved?.watched);
  const allSeen =
    shown.eps.length > 0 &&
    shown.eps.every(({ path: ep }) => watched.has(safeDecode(ep)));

  return (
    <TitlePage
      item={{
        title: shown.title,
        posterURL: shown.posterURL,
        path: safeDecode(pathname),
      }}
      // A series with one season shows it on its own page.
      alsoAt={source ? [] : [`/animerco/seasons/${safeDecode(path)}`]}
      bannerURL={shown.bannerURL}
      altTitle={shown.altTitle}
      facts={kind === 'movies' ? movieFacts(shown) : factsOf(shown)}
      tags={shown.genres}
      description={shown.description}
      anilistURL={anilistPage('anime', shown.id)}
      action={
        <>
          {allSeen && <NextSeason next={nextSeason} />}
          {allSeen && (
            <ReadOn readOn={readOn} main second={!!nextSeason.sequel} />
          )}
          {episode && (
            <WatchButton
              episode={episode}
              going={going}
              movie={kind === 'movies'}
              quiet={allSeen && !!(readOn.end || nextSeason.sequel)}
              title={shown.title}
              coverURL={shown.posterURL}
              series={pathname}
            />
          )}
        </>
      }
      aside={!allSeen && <ReadOn readOn={readOn} />}
    >
      {!data && <EpisodesSkeleton />}
      {data && kind !== 'movies' && (
        <Episodes
          key={path}
          eps={data.eps}
          title={data.title}
          coverURL={data.posterURL}
          series={pathname}
          names={data.names}
          saved={saved}
          fansAt={fansAt}
          onMark={(picked, on) => markEpisodes(key, data, picked, on)}
        />
      )}
    </TitlePage>
  );
}

/** A page of a site where each season is a title of its own */
export function TitleOf({
  source,
  kind,
}: {
  source: SeasonSource;
  kind: SeasonKind;
}) {
  const { a = '' } = useParams();
  return <SeasonPage key={a} path={a} source={source} kind={kind} />;
}

export default function Seasons() {
  const { s = '' } = useParams();
  return <SeasonPage path={s} />;
}
