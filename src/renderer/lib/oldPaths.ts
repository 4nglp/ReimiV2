import { downloadQueue, downloads, progress } from './store';
import type { Progress } from './store';

/**
 * Up to 0.7.0, a chapter on Atsumaru that a group had given a name was kept as
 * another one: "chapter-161" beside "161". What was saved so is put right here.
 */

const isAtsumaru = (key: string) => key.startsWith('atsumaru/');

export const plainPath = (path: string) =>
  path.replace(/^(?:chapter|episode|ch|ep)-(?=\d)/, '');

/** How far a series is, as it comes from the account too */
export function withPlain(key: string, value: unknown): unknown {
  if (!isAtsumaru(key) || !value || typeof value !== 'object') return value;
  const item = value as Progress;
  const read = item.read ?? [];
  const paths = [item.chapterPath, item.next?.path ?? '', ...read];
  if (paths.every((path) => plainPath(path) === path)) return value;
  // How many there are was counted with those that are there twice.
  const { ended, ...rest } = item;
  return {
    ...rest,
    chapterPath: plainPath(item.chapterPath),
    ...(item.next && {
      next: { ...item.next, path: plainPath(item.next.path) },
    }),
    read: [...new Set(read.map(plainPath))],
  };
}

const moveFiles = (key: string, from: string, to: string) =>
  window.electron.ipcRenderer.invoke('move-download', key, from, to);

async function moveDownloads() {
  const old = Object.entries(downloads.get())
    .filter(([key]) => isAtsumaru(key))
    .flatMap(([key, { chapters }]) =>
      Object.keys(chapters)
        .filter((path) => plainPath(path) !== path)
        .map((path) => ({ key, path })),
    );
  // eslint-disable-next-line no-restricted-syntax
  for (const { key, path } of old) {
    const to = plainPath(path);
    // With both of them there, the other one stays as it is, to be removed.
    if (!downloads.get()[key]?.chapters[to]) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await moveFiles(key, path, to);
        downloads.update((all) => {
          const { [path]: moved, ...chapters } = all[key].chapters;
          return {
            ...all,
            [key]: { ...all[key], chapters: { ...chapters, [to]: moved } },
          };
        });
      } catch (error) {
        console.error(error);
      }
    }
  }
}

/** Once the app opens, before anything is shown; the files follow. */
export default function putPathsRight() {
  const all = progress.get();
  const right = Object.entries(all).map(
    ([key, item]) => [key, withPlain(key, item) as Progress] as const,
  );
  if (right.some(([key, item]) => item !== all[key])) {
    progress.set(Object.fromEntries(right));
  }
  const waits = (key: string, path: string) =>
    isAtsumaru(key) && plainPath(path) !== path;
  if (downloadQueue.get().some(({ key, path }) => waits(key, path))) {
    downloadQueue.update((jobs) =>
      jobs.map((job) =>
        isAtsumaru(job.key) ? { ...job, path: plainPath(job.path) } : job,
      ),
    );
  }
  return moveDownloads();
}
