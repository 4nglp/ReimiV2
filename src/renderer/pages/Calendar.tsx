import { MouseEvent, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import TitleItem from '../components/profile/TitleItem';
import Row from '../components/ui/Row';
import Cover from '../components/ui/Cover';
import { LoadError, Message } from '../components/ui/States';
import { NextIcon, PreviousIcon } from '../components/ui/icons';
import useDetails from '../components/useDetails';
import {
  Airing,
  DAYS,
  dayAt,
  dayNames,
  getSchedule,
  isPartial,
  showsOf,
  timeOf,
  weekFrom,
} from '../lib/airing';
import { useLoad } from '../lib/load';
import { usePosters } from '../lib/posters';
import { library, releases } from '../lib/store';
import { useFirstOf } from '../sources/shown';

/** AniList seldom knows more. */
const LAST_WEEK = 3;
const ASKS_EVERY = 6_000;

function Episode({
  airing,
  onAsk,
}: {
  airing: Airing;
  onAsk: (e: MouseEvent) => void;
}) {
  const posterOf = usePosters();
  const { path, title, posterURL, episode, at } = airing;
  const isOver = at < Date.now();
  return (
    <li onContextMenu={onAsk} className="min-w-0">
      <Link
        to={path}
        title={title}
        className="group flex gap-4 rounded-lg wide:block"
      >
        <Cover
          src={posterOf(posterURL, path)}
          title={title}
          className="aspect-[2/3] w-16 !rounded-lg wide:w-full [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]"
        />
        <span className="block min-w-0 self-center wide:mt-2.5">
          <span
            className={`block text-sm font-medium tabular-nums leading-5 ${isOver ? 'text-muted' : ''}`}
          >
            {isOver ? `Aired ${timeOf(at)}` : timeOf(at)}
          </span>
          <bdi className="mt-0.5 line-clamp-2 text-[15px] font-medium leading-5">
            {title}
          </bdi>
          <span className="mt-0.5 block text-sm leading-5 text-muted">
            Episode {episode}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** A week of what is on, of the anime in the library */
export default function Calendar() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const week = Math.min(
    LAST_WEEK,
    Math.max(-1, Number(new URLSearchParams(search).get('week')) || 0),
  );
  const { shows, left } = showsOf(library.use(), releases.use());
  const firstAnime = useFirstOf('Anime');
  const posterOf = usePosters();
  const { ask, details } = useDetails();
  const { from, to } = weekFrom(week);
  // While the library is looked through, AniList isn't asked for each title.
  const known = shows
    .map(({ item }) => item.path)
    .sort()
    .join('\n');
  const latest = useRef(known);
  latest.current = known;
  const [asked, setAsked] = useState(known);
  const isLooking = left > 0;
  useEffect(() => {
    if (!isLooking || !asked) {
      setAsked(known);
      return undefined;
    }
    const timer = setInterval(() => setAsked(latest.current), ASKS_EVERY);
    return () => clearInterval(timer);
  }, [known, asked, isLooking]);
  const {
    data: loaded,
    error,
    retry,
  } = useLoad(asked ? `airing:${from}:${asked}` : null, () => {
    const wanted = new Set(asked.split('\n'));
    return getSchedule(
      shows.filter(({ item }) => wanted.has(item.path)),
      from,
      to,
    );
  });
  // What is there stays while more titles are asked for.
  const before = useRef({ from, data: loaded });
  if (loaded) before.current = { from, data: loaded };
  const data =
    loaded ?? (before.current.from === from ? before.current.data : undefined);

  const turn = (by: 1 | -1) =>
    navigate(`${pathname}?week=${week + by}`, { replace: true });
  const askAbout = (e: MouseEvent, { title, path, posterURL }: Airing) =>
    ask(e, { title: { title, path, coverURL: posterURL } });
  const days = Array.from({ length: DAYS }, (_, i) => {
    const start = dayAt(week * DAYS + i);
    const end = dayAt(week * DAYS + i + 1);
    return {
      start,
      ...dayNames(start),
      items: data?.week.filter(({ at }) => at >= start && at < end) ?? [],
    };
  });

  return (
    <div className="px-8 pb-16 pt-6">
      <div className="mb-8 flex items-center gap-2">
        <div className="me-auto" data-tour="calendar">
          <h1 className="font-heading text-3xl font-semibold">Calendar</h1>
          <p className="mt-1 text-muted">
            When the anime in your library air in Japan, in your time. Subtitles
            follow some hours later.
          </p>
        </div>
        {shows.length > 0 && (
          <>
            {week !== 0 && (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => navigate(pathname, { replace: true })}
              >
                This week
              </button>
            )}
            <button
              type="button"
              aria-label="The week before"
              disabled={week <= -1}
              onClick={() => turn(-1)}
              className="btn btn-quiet btn-icon"
            >
              <PreviousIcon aria-hidden className="h-5 w-5" />
            </button>
            <button
              type="button"
              data-tour="week"
              aria-label="The week after"
              disabled={week >= LAST_WEEK}
              onClick={() => turn(1)}
              className="btn btn-quiet btn-icon"
            >
              <NextIcon aria-hidden className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {left > 0 && (
        <p role="status" className="mb-6 text-muted">
          Looking through your library. {left} {left === 1 ? 'title' : 'titles'}{' '}
          left, and each one shows up here as it&apos;s found.
        </p>
      )}
      {!shows.length && !left && (
        <Message
          title="Nothing is airing"
          action={
            firstAnime && (
              <Link to={`/${firstAnime}`} className="btn btn-primary">
                Browse anime
              </Link>
            )
          }
        >
          Anime that still get new episodes show up here once they are in your
          library.
        </Message>
      )}
      {error && <LoadError source="AniList" retry={retry} />}

      {(shows.length > 0 || left > 0) && !error && (
        <ol className="mb-12 grid gap-8 wide:grid-cols-7 wide:gap-4">
          {days.map(({ start, name, date, isToday, items }) => (
            <li
              key={start}
              // Days with nothing only matter where they stand side by side.
              className={`min-w-0 ${data && !items.length ? 'hidden wide:block' : ''}`}
            >
              <h2
                className={`mb-4 flex items-baseline justify-between gap-2 border-b-2 pb-2 wide:block ${isToday ? 'border-ink' : 'border-line'}`}
              >
                <span
                  className={`block truncate text-[15px] font-semibold ${isToday || items.length ? '' : 'text-muted'}`}
                >
                  {name}
                </span>
                <span className="block truncate text-[13px] font-normal text-muted">
                  {date}
                </span>
              </h2>
              {!data && (
                <div
                  aria-hidden
                  className="skeleton aspect-[2/3] w-16 rounded-lg wide:w-full"
                />
              )}
              <ul className="flex flex-col gap-6">
                {items.map((airing) => (
                  <Episode
                    key={`${airing.path} ${airing.episode}`}
                    airing={airing}
                    onAsk={(e) => askAbout(e, airing)}
                  />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {data && !data.week.length && (
        <p className="mb-12 text-muted">
          Nothing in your library airs in these seven days.
        </p>
      )}

      {!!data?.later.length && (
        <Row title="Later">
          {data.later.map((airing) => (
            <TitleItem
              key={airing.path}
              title={airing.title}
              path={airing.path}
              coverURL={posterOf(airing.posterURL, airing.path)}
              note={`Episode ${airing.episode}, ${dayNames(airing.at).date}`}
              onAsk={(e) => askAbout(e, airing)}
            />
          ))}
        </Row>
      )}
      {data && isPartial(data) && (
        <p className="mb-2 flex items-center gap-4 text-sm text-muted">
          AniList didn&apos;t answer for all of them.
          <button
            type="button"
            className="font-medium text-ink underline-offset-4 hover:underline"
            onClick={retry}
          >
            Try again
          </button>
        </p>
      )}
      {!!data?.undated.length && !isPartial(data) && (
        <p className="text-sm leading-6 text-muted">
          No date is known for <bdi>{data.undated.join(', ')}</bdi>.
        </p>
      )}
      {details}
    </div>
  );
}
