import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import Dialog from '../ui/Dialog';
import { useLoad } from '../../lib/load';
import { seasonPage, usePosters } from '../../lib/posters';
import { safeDecode } from '../../lib/text';
import { watchPath } from '../../lib/watching';
import { factsOf, movieFacts } from '../../pages/animerco/Season';
import {
  AnimeSource,
  LatestEpisode,
  aboutEpisode,
  pageOf,
} from '../../sources/anime';
import { Opening } from '../../types';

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

function Details({
  source,
  episode,
}: {
  source: AnimeSource;
  episode: LatestEpisode;
}) {
  const path = safeDecode(episode.path);
  const { data, error, retry } = useLoad(`about episode:${path}`, () =>
    aboutEpisode(path),
  );
  const posterOf = usePosters();
  const page = data && pageOf(data.key);
  const movie = !!page?.includes('/movies/');
  const facts = data
    ? (movie ? movieFacts(data) : factsOf(data)).filter(({ value }) => value)
    : [];
  // Shahiid's own are covers, the others' pictures of the episode.
  const known = source === 'shahiid' ? episode.coverURL : '';
  const own = data?.posterURL ?? known;
  const poster = page
    ? posterOf(own, page, ...(source === 'animerco' ? [seasonPage(path)] : []))
    : own;

  return (
    <>
      <div className="flex gap-6">
        {poster || error ? (
          <Cover
            src={poster}
            title={episode.title}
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
                The details couldn&apos;t be loaded. The episode may still play.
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
              {data.altTitle && (
                <bdi className="-mt-1 mb-4 block truncate text-muted">
                  {data.altTitle}
                </bdi>
              )}
              <dl className="flex flex-wrap gap-x-7 gap-y-3 text-[15px]">
                {facts.map(({ label, value }) => (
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

      <div className="mt-6 flex justify-end gap-3">
        {page && (
          <Link to={page} className="btn bg-ink/10 hover:bg-ink/20">
            {movie ? 'About this movie' : 'All episodes'}
          </Link>
        )}
        <Link
          to={watchPath('', path)}
          state={
            {
              title: episode.title,
              coverURL: own || undefined,
              pictureURL: known ? undefined : episode.coverURL,
              series: page,
            } satisfies Opening
          }
          className="btn btn-primary min-w-40"
        >
          {movie ? (
            'Watch movie'
          ) : (
            <span className="truncate">
              Watch <bdi>{episode.caption}</bdi>
            </span>
          )}
        </Link>
      </div>
    </>
  );
}

/** What an episode's anime is about, without leaving the list it is in */
export default function EpisodeDetails({
  source,
  episode,
  onClose,
}: {
  source: AnimeSource;
  /** Null closes it */
  episode: LatestEpisode | null;
  onClose: () => void;
}) {
  // It stays while it fades out.
  const [shown, setShown] = useState(episode);
  const count = useRef(0);
  useEffect(() => {
    if (!episode) return;
    count.current += 1;
    setShown(episode);
  }, [episode]);
  if (!shown) return null;
  return (
    <Dialog
      key={count.current}
      open={!!episode && episode === shown}
      onClose={onClose}
      title={shown.title}
      wide
    >
      <Details source={source} episode={shown} />
    </Dialog>
  );
}
