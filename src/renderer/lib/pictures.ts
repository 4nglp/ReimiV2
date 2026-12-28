import { HOMES, originOf, movedTo } from './addresses';
import { online } from './online';
import { pictures } from './store';

/** TMDB's name for a picture, which the site keeps when it copies one */
const TMDB =
  /(?:image\.tmdb\.org\/t\/p\/[^/]+|wp-content\/uploads\/\d+\/\d+)\/([A-Za-z0-9]{26,28})(?:-\d+x\d+)?\.(?:jpe?g|png|webp)$/;

/**
 * The site links to thumbnails as small as 90px. This asks TMDB for the same
 * picture in a proper size, and keeps the site's own after a `#`, which is
 * never sent: `Cover` falls back to it if TMDB doesn't have the picture.
 */
export function sharp(url: string, size: 'w780' | 'w1280' = 'w780') {
  if (url.includes('#')) return url;
  const name = url.match(TMDB)?.[1];
  const original = url.replace(/-\d+x\d+(?=\.\w+$)/, '');
  return name
    ? `https://image.tmdb.org/t/p/${size}/${name}.jpg#${original}`
    : original;
}

/**
 * Where to get a picture from, the best first. What is kept on the computer
 * comes last, or first when there is no connection.
 */
export function sourcesOf(wanted = '') {
  const parts = wanted.split('#').filter(Boolean);
  const here = pictures.get();
  const kept = parts.flatMap((url) => here[url] ?? []);
  const all = parts.flatMap((url) => [movedTo(url) ?? [], url].flat());
  return online.get() ? [...all, ...kept] : [...kept, ...all];
}

/**
 * For an `img`, given before its `src` so that it isn't asked for twice:
 * Atsumaru's host refuses pictures that aren't asked for the way `fetch` does.
 */
export const crossOriginOf = (url = '') =>
  [HOMES['atsumaru files'], originOf('atsumaru files')].some((host) =>
    url.startsWith(`${host}/`),
  )
    ? 'anonymous'
    : undefined;

export function preload(url: string) {
  const image = new Image();
  image.crossOrigin = crossOriginOf(url) ?? null;
  image.src = url;
}
