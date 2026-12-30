import { app, ipcMain, net, protocol } from 'electron';
import { createHash } from 'crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'fs/promises';
import path from 'path';
import { pathToFileURL } from 'url';

export const DOWNLOAD_SCHEME = 'reimi-download';
const FILE = /^(?:\d{1,5}|cover|chapter|details)$/;
const ADDRESS =
  /^\/([\da-f]{40})(?:\/([\da-f]{40}))?\/(\d{1,5}|cover|chapter|details)$/;
const MAX_SIZE = 100 * 1024 * 1024;

const root = () => path.join(app.getPath('userData'), 'downloads');

/** What a series or a chapter is called may not do as a folder's name. */
const folderOf = (name: string) =>
  createHash('sha1').update(name).digest('hex');

function placeOf(series: unknown, chapter: unknown) {
  if (typeof series !== 'string' || !series) throw new Error('No series');
  if (chapter === null) return [folderOf(series)];
  if (typeof chapter !== 'string' || !chapter) throw new Error('No chapter');
  return [folderOf(series), folderOf(chapter)];
}

/**
 * Chapters saved for reading offline, in the app's data folder: a folder for
 * each series, with one for each chapter in it. The page decides what is in
 * them; `reimi-download://file/<series>/<chapter>/<page>` is a page of one.
 */
export default function keepDownloads() {
  ipcMain.handle(
    'keep-download',
    async (_, series, chapter, file: unknown, data: unknown) => {
      const place = placeOf(series, chapter);
      if (typeof file !== 'string' || !FILE.test(file)) {
        throw new Error('Not a name for a file');
      }
      const isText = typeof data === 'string';
      if (!isText && !(data instanceof Uint8Array)) {
        throw new Error('Nothing to keep');
      }
      if (data.length > MAX_SIZE) throw new Error('Too large');
      const folder = path.join(root(), ...place);
      await mkdir(folder, { recursive: true });
      // Closing the app halfway leaves the one from before as it was.
      const target = path.join(folder, file);
      await writeFile(`${target}.part`, data);
      await rename(`${target}.part`, target);
      return `${DOWNLOAD_SCHEME}://file/${[...place, file].join('/')}`;
    },
  );

  /** The words of a file, or null when it is gone */
  ipcMain.handle('read-download', async (_, series, chapter, file: unknown) => {
    const place = placeOf(series, chapter);
    if (typeof file !== 'string' || !FILE.test(file)) return null;
    return readFile(path.join(root(), ...place, file), 'utf8').catch(
      () => null,
    );
  });

  ipcMain.handle('drop-download', (_, series, chapter) =>
    rm(path.join(root(), ...placeOf(series, chapter)), {
      recursive: true,
      force: true,
    }),
  );

  /** For a chapter whose path is another one now */
  ipcMain.handle('move-download', async (_, series, from, to) => {
    const [folder, old] = placeOf(series, from);
    const [, now] = placeOf(series, to);
    if (!old || !now) throw new Error('No chapter');
    const target = path.join(root(), folder, now);
    await rename(path.join(root(), folder, old), target);
    // It has the addresses of its pages, with the folder in them.
    const words = path.join(target, 'chapter');
    const text = await readFile(words, 'utf8');
    await writeFile(words, text.replaceAll(`/${old}/`, `/${now}/`));
  });

  protocol.handle(DOWNLOAD_SCHEME, async ({ url }) => {
    const [, series, chapter = '', file] =
      new URL(url).pathname.match(ADDRESS) ?? [];
    if (!series) return new Response(null, { status: 400 });
    try {
      const { body } = await net.fetch(
        pathToFileURL(path.join(root(), series, chapter, file)).toString(),
      );
      return new Response(body, {
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}
