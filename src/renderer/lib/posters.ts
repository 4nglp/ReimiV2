import { posters } from './store';
import { safeDecode } from './text';

/**
 * The poster someone chose for a title, by the path of its page. It is kept
 * apart from the source's own, which the pages go on saving: that one follows
 * it after a `#`, for when the chosen one can't be loaded, and comes back when
 * the choice is taken away.
 */
export function withPoster(
  all: Record<string, string>,
  own = '',
  paths: string[] = [],
) {
  const chosen = paths.map((path) => all[safeDecode(path)]).find(Boolean);
  if (!chosen) return own;
  return own ? `${chosen}#${own}` : chosen;
}

/** Gives `(own, ...paths)` the poster to show; the first path chosen for counts */
export function usePosters() {
  const all = posters.use();
  return (own: string | undefined, ...paths: string[]) =>
    withPoster(all, own, paths);
}

/** An anime can have two pages, its season's and its series' */
export const seasonPage = (episode: string) =>
  `/animerco/seasons/${safeDecode(episode).split('-الحلقة')[0]}`;

/** Without an address the source's own is shown again. Returns an undo. */
export function choosePoster(paths: string[], url?: string) {
  const keys = paths.map(safeDecode);
  const before = posters.get();
  const put = (valueOf: (key: string) => string | undefined) =>
    posters.update((all) => {
      const next = { ...all };
      keys.forEach((key) => {
        const value = valueOf(key);
        if (value) next[key] = value;
        else delete next[key];
      });
      return next;
    });
  put(() => url);
  return () => put((key) => before[key]);
}

/** The address of a picture someone pasted, or nothing when it isn't one */
export function linkOf(text: string) {
  try {
    const url = new URL(text.trim());
    // What follows a `#` is ours.
    url.hash = '';
    return /^https?:$/.test(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Twice the largest one shown */
const MAX_WIDTH = 640;

/** Makes a picture from the computer small, and keeps it with the app's data */
export async function keepPicture(file: Blob) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_WIDTH / image.width);
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(image.width * scale)),
    Math.max(1, Math.round(image.height * scale)),
  );
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const small = await canvas.convertToBlob({
    type: 'image/webp',
    quality: 0.9,
  });
  return (await window.electron.ipcRenderer.invoke(
    'keep-poster',
    new Uint8Array(await small.arrayBuffer()),
  )) as string;
}
