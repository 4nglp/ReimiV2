import { useMemo } from 'react';
import { dropFiles, keepDetails, keepFile, unlist } from './downloaded';
import { forget, load } from './load';
import { readNext } from './continue';
import createSignal from './signal';
import {
  Progress,
  Queued,
  SavedSeries,
  discarded,
  downloadQueue,
  downloads,
} from './store';
import { safeDecode } from './text';
import { mangaSources } from '../sources/manga';
import { MangaDetails } from '../types';

/**
 * Saves chapters for reading offline: one after another, so that a site isn't
 * asked for more than a reader would. What waits is kept, and goes on the next
 * time the app opens.
 */

const PAGES_AT_ONCE = 4;
const ATTEMPTS = 3;
/** A page that takes longer than this is asked for again */
const TOO_LONG = 60_000;
/** Between two chapters */
const PAUSE = 400;
/** Longer than the message with the undo stays */
const UNDO_TIME = 10_000;

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** The chapter being saved, and how much of it is here, from 0 to 1 */
export const saving = createSignal<{
  key: string;
  path: string;
  share: number;
} | null>(null);

let current: { job: Queued; abort: AbortController } | null = null;

const same = (a: Pick<Queued, 'key' | 'path'>) => (b: typeof a) =>
  a.key === b.key && a.path === b.path;

const isSaved = ({ key, path }: Pick<Queued, 'key' | 'path'>) =>
  !!downloads.get()[key]?.chapters[path];

/* Files that aren't needed any more */

const discard = (key: string, paths: string[]) =>
  discarded.update((all) => [
    ...all,
    ...paths.map((path): [string, string] => [key, path]),
  ]);

const keepAfterAll = (key: string, paths: string[]) =>
  discarded.update((all) =>
    all.filter(([series, path]) => series !== key || !paths.includes(path)),
  );

/** Drops the files of `entries`, but not of those that are wanted again */
async function clean(entries: [string, string][]) {
  const keys = new Set<string>();
  for (const [key, path] of entries) {
    const still = discarded
      .get()
      .some(([series, chapter]) => series === key && chapter === path);
    if (still) {
      // eslint-disable-next-line no-await-in-loop
      if (!isSaved({ key, path })) await dropFiles(key, path);
      keepAfterAll(key, [path]);
      keys.add(key);
    }
  }
  for (const key of keys) {
    const wanted =
      downloads.get()[key] ||
      downloadQueue.get().some((job) => job.key === key) ||
      discarded.get().some(([series]) => series === key);
    // Its cover and details
    // eslint-disable-next-line no-await-in-loop
    if (!wanted) await dropFiles(key, null);
  }
}

/* Saving */

async function fetchFile(url: string, stopped: AbortSignal) {
  const request = new AbortController();
  const cancel = () => request.abort();
  stopped.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, TOO_LONG);
  try {
    const res = await fetch(url, { signal: request.signal });
    if (res.status === 404 || res.status === 410) throw new Error('gone');
    if (!res.ok) throw new Error(`Responded ${res.status}`);
    const type = res.headers.get('content-type') ?? '';
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length || /^text\/|json/.test(type)) {
      throw new Error('Not a picture');
    }
    return bytes;
  } finally {
    clearTimeout(timer);
    stopped.removeEventListener('abort', cancel);
  }
}

async function fetchPage(
  url: string,
  stopped: AbortSignal,
  attempts = ATTEMPTS,
): Promise<Uint8Array> {
  try {
    return await fetchFile(url, stopped);
  } catch (error) {
    const gone = error instanceof Error && error.message === 'gone';
    if (gone || attempts <= 1 || stopped.aborted) throw error;
    await wait(1000);
    return fetchPage(url, stopped, attempts - 1);
  }
}

/** The poster as well, for the list; without it the title is shown. */
async function keepCover(key: string, url: string, stopped: AbortSignal) {
  for (const part of url.split('#').filter(Boolean)) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const bytes = await fetchFile(part, stopped);
      // eslint-disable-next-line no-await-in-loop
      return await keepFile(key, null, 'cover', bytes);
    } catch {
      // The next one may still load.
    }
  }
  return undefined;
}

async function save({ key, path }: Queued, stopped: AbortSignal) {
  const slash = key.indexOf('/');
  const source = mangaSources[key.slice(0, slash)];
  if (!source) throw new Error('This source is no longer available');
  const manga = key.slice(slash + 1);
  const [details, chapter] = await Promise.all([
    load(`details:${key}`, () => source.details(manga)),
    load(`chapter:${key}/${path}`, () => source.chapter(manga, path)),
  ]);
  const { text, pages } = chapter;
  if (!(text ?? pages).length) throw new Error('The site has no pages for it');

  let bytes = 0;
  const kept: string[] = [];
  let next = 0;
  const work = async (): Promise<void> => {
    const index = next;
    if (index >= pages.length) return;
    next += 1;
    const page = await fetchPage(pages[index], stopped);
    if (stopped.aborted) throw new Error('Stopped');
    kept[index] = await keepFile(key, path, `${index + 1}`, page);
    bytes += page.length;
    saving.set({
      key,
      path,
      share: kept.filter(Boolean).length / pages.length,
    });
    await work();
  };
  if (!text) await Promise.all(Array.from({ length: PAGES_AT_ONCE }, work));

  // Last, so that a chapter with this file is a whole one.
  const words = JSON.stringify({ ...chapter, pages: kept });
  await keepFile(key, path, 'chapter', words);
  const before = downloads.get()[key];
  if (!before) await keepDetails(key, details);
  const coverURL =
    before?.coverURL ?? (await keepCover(key, details.posterURL, stopped));
  if (stopped.aborted) throw new Error('Stopped');

  const index = details.chapters.findIndex(
    (item) => safeDecode(item.path) === path,
  );
  downloads.update((all) => ({
    ...all,
    [key]: {
      title: details.title,
      posterURL: details.posterURL,
      coverURL,
      chapters: {
        ...all[key]?.chapters,
        [path]: {
          title: details.chapters[index]?.title ?? chapter.title,
          place: index < 0 ? 0 : details.chapters.length - index,
          bytes: bytes + new Blob([words]).size,
          at: Date.now(),
        },
      },
    },
  }));
  // What was loaded has the addresses on the site.
  forget(`chapter:${key}/${path}`);
}

const reasonOf = (error: unknown) =>
  error instanceof Error && error.message === 'gone'
    ? 'Some of its pages were deleted from the site'
    : "It couldn't be loaded from the site";

const online = () =>
  navigator.onLine
    ? undefined
    : new Promise<void>((resolve) => {
        window.addEventListener('online', () => resolve(), { once: true });
      });

let running = false;

/** Works through the queue; does nothing if that is happening already */
async function run() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      // eslint-disable-next-line no-await-in-loop
      await online();
      const job = downloadQueue.get().find(({ error }) => !error);
      if (!job) break;
      const abort = new AbortController();
      current = { job, abort };
      saving.set({ key: job.key, path: job.path, share: 0 });
      let error: string | undefined;
      try {
        // eslint-disable-next-line no-await-in-loop
        if (!isSaved(job)) await save(job, abort.signal);
      } catch (reason) {
        // The other pages needn't be waited for.
        abort.abort();
        if (!navigator.onLine) error = 'offline';
        else {
          console.error(reason);
          error = reasonOf(reason);
        }
      }
      current = null;
      saving.set(null);
      // Without a connection it is tried again, once there is one.
      if (error !== 'offline') {
        const stillWanted = downloadQueue.get().some(same(job));
        downloadQueue.update((all) =>
          error
            ? all.map((item) => (same(job)(item) ? { ...item, error } : item))
            : all.filter((item) => !same(job)(item)),
        );
        if (error || !stillWanted) {
          if (!isSaved(job)) discard(job.key, [job.path]);
          // eslint-disable-next-line no-await-in-loop
          await clean([[job.key, job.path]]).catch(console.error);
        }
      }
      // eslint-disable-next-line no-await-in-loop
      await wait(PAUSE);
    }
  } finally {
    running = false;
  }
}

/** For when the app opens: what was left over, and what was still waiting */
export async function resumeDownloads() {
  await clean(discarded.get()).catch(console.error);
  await run();
}

/** Puts chapters in the queue, the first of the series first */
export function download(key: string, details: MangaDetails, paths: string[]) {
  const wanted = new Set(paths);
  const waits = downloadQueue.get();
  const jobs = [...details.chapters].reverse().flatMap((chapter): Queued[] => {
    const path = safeDecode(chapter.path);
    const job = { key, path };
    if (!wanted.has(path) || isSaved(job)) return [];
    if (waits.some((item) => same(job)(item) && !item.error)) return [];
    return [
      {
        ...job,
        title: chapter.title,
        series: details.title,
        posterURL: details.posterURL,
      },
    ];
  });
  keepAfterAll(key, paths);
  downloadQueue.update((all) => [
    ...all.filter((item) => !jobs.some(same(item))),
    ...jobs,
  ]);
  run();
  return jobs.length;
}

export function tryAgain() {
  downloadQueue.update((all) => all.map(({ error: _, ...job }) => job));
  run();
}

/** Takes chapters out of the queue; without any, all of them */
export function stopDownloads(wanted?: Pick<Queued, 'key' | 'path'>[]) {
  const stops = (job: Queued) => !wanted || wanted.some(same(job));
  downloadQueue.update((all) => all.filter((job) => !stops(job)));
  if (current && stops(current.job)) current.abort.abort();
}

/** The files stay a little longer, for the undo it returns. */
export function removeDownloads(key: string, paths: string[]) {
  const before = downloads.get()[key];
  if (!before) return () => {};
  const removed = paths.filter((path) => before.chapters[path]);
  unlist(key, removed);
  discard(key, removed);
  const timer = setTimeout(() => {
    clean(removed.map((path) => [key, path])).catch(console.error);
  }, UNDO_TIME);
  return () => {
    clearTimeout(timer);
    keepAfterAll(key, removed);
    downloads.update((all) => ({
      ...all,
      [key]: {
        ...before,
        chapters: {
          ...Object.fromEntries(
            removed.map((path) => [path, before.chapters[path]]),
          ),
          ...all[key]?.chapters,
        },
      },
    }));
  };
}

/* For the screens */

export type DownloadState = 'saved' | 'saving' | 'waiting' | 'failed';

/** What there is to say about each chapter of a series, by path */
export function useDownloadStates(key: string) {
  const saved = downloads.use()[key]?.chapters;
  const queue = downloadQueue.use();
  const now = saving.use();
  const path = now?.key === key ? now.path : undefined;
  const states = useMemo(() => {
    const all = new Map<string, DownloadState>();
    queue.forEach((job) => {
      if (job.key === key) all.set(job.path, job.error ? 'failed' : 'waiting');
    });
    Object.keys(saved ?? {}).forEach((chapter) => all.set(chapter, 'saved'));
    if (path && all.get(path) === 'waiting') all.set(path, 'saving');
    return all;
  }, [saved, queue, key, path]);
  return { states, share: path ? now!.share : 0 };
}

export const sizeOfAll = ({ chapters }: SavedSeries) =>
  Object.values(chapters).reduce((sum, { bytes }) => sum + bytes, 0);

/** In the order they are read */
export const inOrder = ({ chapters }: SavedSeries) =>
  Object.entries(chapters)
    .map(([path, chapter]) => ({ path, ...chapter }))
    .sort((a, b) => a.place - b.place);

/**
 * The saved chapter to go on with: the one that was left, or else the first
 * after it that isn't read
 */
export function upNextIn(series: SavedSeries, progress?: Progress) {
  const saved = inOrder(series);
  if (!progress) return saved[0];
  const going = readNext(progress);
  const read = new Set(progress.read);
  const here = saved.findIndex(({ path }) => path === going.chapterPath);
  if (here >= 0 && !going.caughtUp) return saved[here];
  return saved.slice(here + 1).find(({ path }) => !read.has(path));
}
