import { useEffect } from 'react';
import { useArt } from './art';
import { findSince } from './cloud';
import { useGoing } from './continue';
import { load } from './load';
import { online } from './online';
import { useAvatar } from './profile';
import type { Presence } from './discord';
import { Me, SeriesItem, cloudUser, library, me } from './store';
import { safeDecode } from './text';

export const MAX_NAME = 40;
export const MAX_BIO = 300;

/** Google gives a small one; it has the same in every size. */
export const largePicture = (url = '') => url.replace(/=s\d+(-c)?$/, '=s384-c');

const joined = new Intl.DateTimeFormat('en', {
  month: 'long',
  year: 'numeric',
});

/** "December 2026", or nothing when it isn't known */
export function sinceText(since?: string) {
  const time = Date.parse(since ?? '');
  return Number.isNaN(time) ? '' : joined.format(time);
}

/**
 * Who uses the app: what they chose for their profile, then what their Google
 * account says, then AniList's.
 */
export function useMe() {
  const mine = me.use();
  const user = cloudUser.use();
  const aniList = useAvatar();
  return {
    name: mine.name ?? user?.name ?? aniList?.name,
    bio: mine.bio ?? '',
    picture: mine.picture ?? (largePicture(user?.picture) || aniList?.avatar),
    since: sinceText(user?.since),
    user,
  };
}

/**
 * What Discord shows while the profile is open: the picture that is on it, and
 * the name chosen for it or AniList's. Everyone there can see it, so the name
 * of the Google account, often one's real one, is left out.
 */
export function profilePresence(
  { name }: Me,
  picture?: string,
  aniListName?: string,
): Presence {
  const shown = name ?? aniListName;
  return {
    kind: 'browsing',
    title: shown ?? 'On the profile',
    label: shown && 'On the profile',
    // One from the computer has no address, so it is the logo then.
    coverURL: picture,
  };
}

/** While someone else's profile is open: they made it public themselves. */
export const personPresence = (person: {
  username: string;
  name: string;
  picture?: string;
}): Presence => ({
  kind: 'browsing',
  title: `Checking ${person.name}'s profile`,
  label: `@${person.username}`,
  coverURL: person.picture,
});

/** Asks for it once, where it isn't known yet */
export function useSince() {
  const user = cloudUser.use();
  const isOnline = online.use();
  const missing = !!user && !user.expired && !user.since && isOnline;
  const id = missing ? user.id : '';
  useEffect(() => {
    if (id) findSince().catch(console.error);
  }, [id]);
}

/** Without a banner of one's own: artwork of the title opened last */
export function useOwnBanner() {
  const { banner } = me.use();
  const going = useGoing();
  const items = library.use();
  const byPath = new Map(items.map((item) => [safeDecode(item.path), item]));
  const last = going
    .map(({ about }) => byPath.get(safeDecode(about)))
    .find((item): item is SeriesItem => !!item);
  const wanted = last ?? items.at(-1);
  const { pictures } = useArt(banner || !wanted ? [] : [wanted]);
  return banner ?? (wanted && pictures[wanted.path]?.pictures[0]);
}

/** The account keeps it, and takes no more than this */
const MAX_BYTES = 130_000;

/**
 * Makes a picture from the computer small enough to be kept in the account:
 * cut to fit `width` and `height` from its middle.
 */
export async function shrink(
  file: Blob,
  width: number,
  height: number,
  most = MAX_BYTES,
) {
  const image = await createImageBitmap(file);
  // As large as it is, but never wider or higher than asked for
  const cover = Math.max(width / image.width, height / image.height);
  const scale = Math.min(1, cover);
  const shape = width / height;
  const cut = {
    width: Math.min(image.width, image.height * shape),
    height: Math.min(image.height, image.width / shape),
  };
  const draw = async (size: number, quality: number) => {
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(cut.width * scale * size)),
      Math.max(1, Math.round(cut.height * scale * size)),
    );
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      image,
      (image.width - cut.width) / 2,
      (image.height - cut.height) / 2,
      cut.width,
      cut.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    return canvas.convertToBlob({ type: 'image/webp', quality });
  };
  const tries = [
    [1, 0.86],
    [1, 0.7],
    [1, 0.5],
    [0.7, 0.6],
    [0.5, 0.5],
  ];
  let small: Blob | undefined;
  for (let i = 0; i < tries.length; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    small = await draw(tries[i][0], tries[i][1]);
    if (small.size <= most) break;
  }
  image.close();
  if (!small || small.size > most) throw new Error('Too large');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(small);
  });
}

/** The picture itself instead of its address, or nothing if it's gone */
export const embed = (
  url: string,
  width: number,
  height: number,
  most: number,
) =>
  load(`embedded:${width}:${url}`, async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`The picture answered ${res.status}`);
    return shrink(await res.blob(), width, height, most);
  }).catch((error) => {
    console.error(error);
    return undefined;
  });
