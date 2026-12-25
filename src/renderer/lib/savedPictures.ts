import { ownCoverOf } from './continue';
import { dropFiles, keepFile, savedDetails } from './downloaded';
import fetchFile from './fetchFile';
import { online } from './online';
import { withPoster } from './posters';
import {
  art,
  downloads,
  favorites,
  library,
  pictures,
  posters,
  scenes,
} from './store';

/**
 * Pictures kept on the computer for when there is no connection: the covers of
 * the library and the favorites, and all that the pages of downloaded titles
 * show. `sourcesOf` in `pictures.ts` finds them again.
 */

const FOLDER = 'pictures';
const AT_ONCE = 3;
/** Several things often change together. */
const SOON = 3000;

/** Each is an address, with the ones to use instead after a `#` */
async function wantedPictures() {
  const chosen = posters.get();
  const covers = [...library.get(), ...favorites.get()].map((item) =>
    withPoster(chosen, ownCoverOf(item), [item.path]),
  );
  const keys = Object.keys(downloads.get());
  const pages = await Promise.all(
    keys.map(async (key) => {
      const details = await savedDetails(key);
      const page = `/${key.replace('/', '/manga/')}`;
      const scene = scenes.get()[key];
      return [
        withPoster(chosen, downloads.get()[key]?.posterURL, [page]),
        details?.bannerURL,
        details?.largeCoverURL,
        scene?.logo,
        scene?.pictures[0],
        art.get()[page]?.pictures[0],
      ];
    }),
  );
  return [...new Set([...covers, ...pages.flat()])].filter(
    (url): url is string => !!url,
  );
}

const addressesOf = (wanted: string) =>
  wanted.split('#').filter((url) => /^https?:/.test(url));

/** Keeps the first of them that loads */
async function keep(wanted: string) {
  const urls = addressesOf(wanted);
  // One from the computer is there already.
  if (!wanted.startsWith('http') || urls.some((url) => pictures.get()[url])) {
    return;
  }
  for (const url of urls) {
    if (!online.get()) return;
    try {
      // eslint-disable-next-line no-await-in-loop
      const address = await keepFile(
        FOLDER,
        url,
        'cover',
        // eslint-disable-next-line no-await-in-loop
        await fetchFile(url),
      );
      pictures.update((all) => ({ ...all, [url]: address }));
      return;
    } catch {
      // The next one may still load.
    }
  }
}

async function sync() {
  const wanted = await wantedPictures();
  const waiting = [...wanted];
  const work = async (): Promise<void> => {
    const next = waiting.shift();
    if (!next || !online.get()) return;
    await keep(next);
    await work();
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  const needed = new Set(wanted.flatMap(addressesOf));
  const old = Object.keys(pictures.get()).filter((url) => !needed.has(url));
  if (!old.length || !online.get()) return;
  pictures.update((all) =>
    Object.fromEntries(Object.entries(all).filter(([url]) => needed.has(url))),
  );
  await Promise.all(old.map((url) => dropFiles(FOLDER, url)));
}

let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;

function soon() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!online.get()) return;
    if (running) {
      soon();
      return;
    }
    running = true;
    await sync().catch(console.error);
    running = false;
  }, SOON);
}

/** Call once. Goes over them whenever what they are of has changed. */
export default function keepPictures() {
  const stops = [library, favorites, downloads, posters, scenes, online].map(
    ({ subscribe }) => subscribe(soon),
  );
  soon();
  return () => {
    clearTimeout(timer);
    stops.forEach((stop) => stop());
  };
}
