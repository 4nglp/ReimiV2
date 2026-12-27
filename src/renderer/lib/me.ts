import { useEffect } from 'react';
import shrinkAnimated from './animated';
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

/** "@someone, 3 followers" */
const handle = (username: string, followers?: number) =>
  `@${username}${
    followers === undefined
      ? ''
      : `, ${followers} ${followers === 1 ? 'follower' : 'followers'}`
  }`;

/**
 * What Discord shows while the profile is open: the picture that is on it, and
 * the name chosen for it or AniList's. Everyone there can see it, so the name
 * of the Google account, often one's real one, is left out.
 */
export function profilePresence(
  { name }: Me,
  picture?: string,
  aniListName?: string,
  /** Once it is public */
  page?: { username: string; followers?: number; pictureURL?: string },
): Presence {
  const shown = name ?? aniListName;
  return {
    kind: 'browsing',
    title: shown ?? 'On the profile',
    label: page
      ? handle(page.username, page.followers)
      : shown && 'On the profile',
    // One from the computer only has an address on a public profile.
    coverURL: picture?.startsWith('data:') ? page?.pictureURL : picture,
  };
}

/** While someone else's profile is open: they made it public themselves. */
export const personPresence = (person: {
  username: string;
  name: string;
  picture?: string;
  pictureURL?: string;
  followers?: number;
}): Presence => ({
  kind: 'browsing',
  title: `Checking ${person.name}'s profile`,
  label: handle(person.username, person.followers),
  coverURL: person.pictureURL ?? person.picture,
});

/** While a chat with a friend is open: with whom, never what is said */
export const chatPresence = (friend: {
  username: string;
  name: string;
  picture?: string;
  pictureURL?: string;
}): Presence => ({
  kind: 'browsing',
  title: `Talking to ${friend.name}`,
  label: handle(friend.username),
  coverURL: friend.pictureURL ?? friend.picture,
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
/** What others are sent; one that moves is never larger, here either. */
export const MOST = { picture: 75_000, banner: 130_000 };
const MOVING = {
  picture: { width: 288, height: 288 },
  banner: { width: 1280, height: 427 },
};
const SENT = {
  // One that is still needs no more.
  picture: { width: 256, height: 256, most: 30_000 },
  banner: { width: 1920, height: 640, most: MOST.banner },
};

const toURL = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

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
  return toURL(small);
}

type Shape = keyof typeof MOST;

/** A GIF that goes on moving, or `null` for a picture that doesn't */
export async function shrinkMoving(file: Blob, shape: Shape) {
  const { width, height } = MOVING[shape];
  const small = await shrinkAnimated(file, width, height, MOST[shape]);
  return small && toURL(small);
}

/** Making one that moves takes seconds, so each is only made once. */
const moving = new Map<string, Promise<string | null>>();
const movingFrom = (url: string, file: Blob, shape: Shape) => {
  const key = `${shape}:${url}`;
  const made =
    moving.get(key) ??
    shrinkMoving(file, shape).catch((error) => {
      // A still one is better than none.
      console.error(error);
      return null;
    });
  moving.set(key, made);
  return made;
};

/** The picture itself instead of its address, or nothing if it's gone */
export const embed = (url: string, shape: Shape) =>
  load(`embedded:${shape}:${url}`, async () => {
    // One that moves was made small when it was chosen.
    if (url.startsWith('data:image/avif;')) return url;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`The picture answered ${res.status}`);
    const file = await res.blob();
    const { width, height, most } = SENT[shape];
    return (
      (await movingFrom(url, file, shape)) ?? shrink(file, width, height, most)
    );
  }).catch((error) => {
    console.error(error);
    return undefined;
  });
