import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import Cover from '../components/ui/Cover';
import Menu, { MenuItem } from '../components/ui/Menu';
import { Message } from '../components/ui/States';
import { sayUndo } from '../components/ui/Toast';
import { MoreIcon } from '../components/ui/icons';
import { readNext } from '../lib/continue';
import {
  inOrder,
  removeDownloads,
  saving,
  sizeOfAll,
  stopDownloads,
  tryAgain,
  upNextIn,
} from '../lib/downloads';
import { online } from '../lib/online';
import { usePosters } from '../lib/posters';
import {
  Queued,
  SavedSeries,
  downloadQueue,
  downloads,
  progress,
} from '../lib/store';
import { chapterLabel, countChapters, percent, sizeOf } from '../lib/text';
import { mangaSources } from '../sources/manga';
import { useFirstOf } from '../sources/shown';

const pageOf = (key: string) => {
  const slash = key.indexOf('/');
  const manga = encodeURIComponent(key.slice(slash + 1));
  return { source: key.slice(0, slash), manga };
};

const aboutOf = (key: string) => {
  const { source, manga } = pageOf(key);
  return `/${source}/manga/${manga}`;
};

/** What is being saved, what waits, and what couldn't be */
function Queue({ jobs }: { jobs: Queued[] }) {
  const now = saving.use();
  const isOnline = online.use();
  const failed = jobs.filter(({ error }) => error);
  const waiting = jobs.filter(({ error }) => !error);
  const current = waiting.find(
    ({ key, path }) => key === now?.key && path === now.path,
  );
  const first = current ?? waiting[0];
  const share = current ? now!.share : 0;

  return (
    <section aria-label="Downloading" className="mt-6 flex flex-col gap-3">
      {first && (
        <div className="rounded-2xl bg-surface p-5">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                <bdi>{first.series}</bdi>
              </p>
              <p className="mt-1 text-sm tabular-nums text-muted">
                {chapterLabel(first.title)}
                {waiting.length > 1 &&
                  `, then ${countChapters(waiting.length - 1)}`}
              </p>
            </div>
            <span className="text-sm tabular-nums">
              {isOnline ? percent(share, 1) : 'Waits for a connection'}
            </span>
            <button
              type="button"
              className="btn bg-ink/10 hover:bg-ink/20"
              onClick={() => stopDownloads(waiting)}
            >
              Stop
            </button>
          </div>
          <div
            role="progressbar"
            aria-label={`Downloading ${chapterLabel(first.title)}`}
            aria-valuenow={Math.floor(share * 100)}
            className="mt-4 h-1 overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full origin-left bg-ink transition-transform duration-200 ease-out"
              // Starts over for each chapter instead of running back
              key={`${first.key}/${first.path}`}
              style={{ transform: `scaleX(${share})` }}
            />
          </div>
        </div>
      )}
      {failed.length > 0 && (
        <div className="rounded-2xl bg-surface p-5">
          <div className="flex items-center gap-2">
            <p className="flex-1 font-semibold">
              {countChapters(failed.length)} couldn&apos;t be downloaded
            </p>
            <button
              type="button"
              className="btn bg-ink/10 hover:bg-ink/20"
              onClick={tryAgain}
            >
              Try again
            </button>
            <button
              type="button"
              className="btn px-4 text-muted hover:text-ink"
              onClick={() => stopDownloads(failed)}
            >
              Dismiss
            </button>
          </div>
          <ul className="mt-3 flex max-h-40 flex-col gap-1.5 overflow-y-auto overscroll-contain text-sm text-muted">
            {failed.map(({ key, path, series, title, error }) => (
              <li key={`${key}/${path}`}>
                <bdi className="text-ink">{series}</bdi> {chapterLabel(title)}:{' '}
                {error}.
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Series({ id, series }: { id: string; series: SavedSeries }) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const close = useCallback(() => setMenu(null), []);
  const posterOf = usePosters();
  const known = progress.use()[id];
  const { source, manga } = pageOf(id);
  const about = aboutOf(id);

  const chapters = inOrder(series);
  const read = new Set(known?.read);
  const finished = chapters.filter(({ path }) => read.has(path));
  const next = upNextIn(series, known);
  const continues = !!known && readNext(known).chapterPath === next?.path;
  const first = next ?? chapters[0];

  const remove = (paths: string[]) =>
    sayUndo(
      `${countChapters(paths.length)} removed from downloads`,
      removeDownloads(id, paths),
    );
  const items: MenuItem[] = [
    ...(finished.length && finished.length < chapters.length
      ? [
          {
            label: 'Remove read ones',
            note: countChapters(finished.length),
            onSelect: () => remove(finished.map(({ path }) => path)),
          },
        ]
      : []),
    {
      label: 'Remove all',
      hold: true,
      onSelect: () => remove(chapters.map(({ path }) => path)),
    },
  ];
  let verb = 'Read';
  if (!next) verb = 'Read again';
  else if (continues) verb = 'Continue';

  return (
    <li
      data-tour="downloaded"
      className="flex items-center gap-5 border-b border-line py-4"
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <Link
        to={about}
        className="group flex min-w-0 flex-1 items-center gap-5 rounded-lg"
      >
        <Cover
          src={posterOf(series.posterURL, about)}
          title={series.title}
          className="h-24 w-16"
        />
        <span className="min-w-0">
          <span className="line-clamp-2 font-semibold underline-offset-4 group-hover:underline">
            <bdi>{series.title}</bdi>
          </span>
          <span className="mt-1 block text-sm tabular-nums text-muted">
            {countChapters(chapters.length)}, {sizeOf(sizeOfAll(series))}
            {finished.length > 0 && `, ${finished.length} read`}
          </span>
          <span className="mt-1 block text-sm text-muted">
            {mangaSources[source]?.name}
          </span>
        </span>
      </Link>
      <Link
        to={`/${source}/read/${manga}/${encodeURIComponent(first.path)}`}
        state={{ title: series.title, coverURL: series.posterURL }}
        className="btn btn-quiet"
      >
        <span>
          {verb} <bdi>{chapterLabel(first.title)}</bdi>
        </span>
      </Link>
      <button
        type="button"
        data-menu
        aria-label={`More for ${series.title}`}
        title="More"
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setMenu({ x: box.left, y: box.bottom + 8 });
        }}
        className="btn btn-quiet btn-icon"
      >
        <MoreIcon aria-hidden className="h-5 w-5" />
      </button>
      {menu && (
        <Menu at={menu} title={series.title} onClose={close} items={items} />
      )}
    </li>
  );
}

const newestOf = ({ chapters }: SavedSeries) =>
  Math.max(...Object.values(chapters).map(({ at }) => at));

export default function Downloads() {
  const all = Object.entries(downloads.use()).sort(
    ([, a], [, b]) => newestOf(b) - newestOf(a),
  );
  const jobs = downloadQueue.use();
  const isOnline = online.use();
  const firstManga = useFirstOf('Manga');
  const count = all.reduce(
    (sum, [, { chapters }]) => sum + Object.keys(chapters).length,
    0,
  );
  const size = all.reduce((sum, [, series]) => sum + sizeOfAll(series), 0);

  return (
    <div className="px-8 pb-16 pt-6">
      <h1
        data-tour="downloads"
        className="w-fit font-heading text-3xl font-semibold"
      >
        Downloads
        {count > 0 && (
          <span className="ms-3 font-sans text-base font-normal tabular-nums text-muted">
            {countChapters(count)}, {sizeOf(size)}
          </span>
        )}
      </h1>
      {jobs.length > 0 && <Queue jobs={jobs} />}
      {all.length > 0 && (
        <ul className="mt-6 border-t border-line">
          {all.map(([key, series]) => (
            <Series key={key} id={key} series={series} />
          ))}
        </ul>
      )}
      {all.length === 0 && jobs.length === 0 && (
        <Message
          title="Nothing downloaded yet"
          action={
            isOnline &&
            firstManga && (
              <Link to={`/${firstManga}`} className="btn btn-quiet">
                Browse manga
              </Link>
            )
          }
        >
          Open a manga or a novel and press Download over its chapters. They can
          then be read here without a connection.
        </Message>
      )}
    </div>
  );
}
