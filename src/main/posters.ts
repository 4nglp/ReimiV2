import { app, ipcMain, net, protocol } from 'electron';
import { createHash } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { pathToFileURL } from 'url';

export const POSTER_SCHEME = 'reimi-poster';
const NAME = /^\/([\da-f]{40}\.webp)$/;
/** The page makes them small first */
const MAX_SIZE = 5 * 1024 * 1024;

const folder = () => path.join(app.getPath('userData'), 'posters');

/**
 * Posters from the computer: the page hands one over and gets its address,
 * `reimi-poster://file/<name>`. They are named by what is in them, so the same
 * picture is kept once.
 */
export default function keepPosters() {
  ipcMain.handle('keep-poster', async (_, bytes: unknown) => {
    if (!(bytes instanceof Uint8Array) || bytes.length > MAX_SIZE) {
      throw new Error('Not a poster');
    }
    const name = `${createHash('sha1').update(bytes).digest('hex')}.webp`;
    await mkdir(folder(), { recursive: true });
    await writeFile(path.join(folder(), name), bytes);
    return `${POSTER_SCHEME}://file/${name}`;
  });

  protocol.handle(POSTER_SCHEME, async ({ url }) => {
    const name = new URL(url).pathname.match(NAME)?.[1];
    if (!name) return new Response(null, { status: 400 });
    try {
      return await net.fetch(
        pathToFileURL(path.join(folder(), name)).toString(),
      );
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}
