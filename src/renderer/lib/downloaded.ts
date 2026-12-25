import { forget } from './load';
import { downloads } from './store';
import { ChapterPages, MangaDetails } from '../types';

/* What is saved, for the sources: they look here before asking their site. */

const invoke = (
  channel: 'keep-download' | 'read-download' | 'drop-download',
  ...args: unknown[]
) => window.electron.ipcRenderer.invoke(channel, ...args);

/** `chapter` is null for what belongs to the whole series. */
export const keepFile = (
  key: string,
  chapter: string | null,
  file: string,
  data: Uint8Array | string,
) => invoke('keep-download', key, chapter, file, data) as Promise<string>;

export const dropFiles = (key: string, chapter: string | null) =>
  invoke('drop-download', key, chapter) as Promise<void>;

async function readFile<T>(key: string, chapter: string | null, file: string) {
  const text = (await invoke('read-download', key, chapter, file)) as
    | string
    | null;
  return text ? (JSON.parse(text) as T) : null;
}

/** Takes chapters off the list; their files are dropped apart from it. */
export function unlist(key: string, paths: string[]) {
  downloads.update(({ [key]: series, ...others }) => {
    if (!series) return others;
    const chapters = { ...series.chapters };
    paths.forEach((path) => delete chapters[path]);
    return Object.keys(chapters).length
      ? { ...others, [key]: { ...series, chapters } }
      : others;
  });
  // It would still have the addresses of the files.
  paths.forEach((path) => forget(`chapter:${key}/${path}`));
}

export async function savedChapter(
  key: string,
  path: string,
): Promise<ChapterPages | null> {
  if (!downloads.get()[key]?.chapters[path]) return null;
  const chapter = await readFile<ChapterPages>(key, path, 'chapter').catch(
    () => null,
  );
  // Someone emptied the folder.
  if (!chapter) unlist(key, [path]);
  return chapter;
}

export const keepDetails = (key: string, details: MangaDetails) =>
  keepFile(key, null, 'details', JSON.stringify(details));

/** The title's page as it was the last time its site could be reached */
export const savedDetails = async (key: string) =>
  downloads.get()[key]
    ? readFile<MangaDetails>(key, null, 'details').catch(() => null)
    : null;
