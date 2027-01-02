import { useEffect } from 'react';
import { forgetLists } from './load';
import { online, whenOnline } from './online';
import { addresses } from './store';

/**
 * Where the sites are. They move now and then, so what is written here can be
 * corrected for everyone without a new version: `docs/sources.json` on GitHub
 * has the addresses of today, and the app reads it.
 */
export const HOMES = {
  anizone: 'https://anizone.st',
  shahiid: 'https://shahiid-anime.net',
  animerco: 'https://jet.animerco.org',
  atsumaru: 'https://atsu.moe',
  /** Its pages and covers */
  'atsumaru files': 'https://cdn.atsu.moe',
  despair: 'https://despair-world.com',
  '3asq': 'https://3asq.online',
  kolnovel: 'https://kolnovel.com',
  novelphoenix: 'https://novelphoenix.com',
};
export type Home = keyof typeof HOMES;

/**
 * Where they were before that. Pictures were kept with these addresses, and an
 * old list may still have them.
 */
const FORMER: Partial<Record<Home, string[]>> = {
  anizone: ['https://anizone.to'],
};

const LIST = 'https://4nglp.github.io/ReimiV2/sources.json';
const EVERY = 30 * 60_000;
/** The sources wait for it when the app opens. */
const TIMEOUT = 4_000;

/** Only what the app knows, and only whole sites */
export function readList(value: unknown): Partial<Record<Home, string>> {
  if (!value || typeof value !== 'object') return {};
  const all = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(HOMES).flatMap((id) => {
      const address = Object.hasOwn(all, id) ? all[id] : undefined;
      if (typeof address !== 'string') return [];
      const plain = address.trim().replace(/\/$/, '');
      // A list from before the site moved, when the app knows better
      if (FORMER[id as Home]?.includes(plain.toLowerCase())) return [];
      return /^https:\/\/(?:[a-z\d-]+\.)+[a-z]{2,}$/i.test(plain)
        ? [[id, plain.toLowerCase()]]
        : [];
    }),
  );
}

let known: { from: unknown; list: ReturnType<typeof readList> } | undefined;

/** Without a slash at its end. Every cover asks, so it is read only once. */
export function originOf(id: Home): string {
  const from = addresses.get();
  if (known?.from !== from) known = { from, list: readList(from) };
  return known.list[id] ?? HOMES[id];
}

/** The same picture where the site is now, for one that was kept before */
export function movedTo(url: string) {
  const ids = Object.keys(HOMES) as Home[];
  // eslint-disable-next-line no-restricted-syntax
  for (const id of ids) {
    const from = [HOMES[id], ...(FORMER[id] ?? [])].find((home) =>
      url.startsWith(`${home}/`),
    );
    if (from) {
      const now = originOf(id);
      return now === from ? undefined : now + url.slice(from.length);
    }
  }
  return undefined;
}

/** The sources whose lists came from there */
const listsOf = (id: Home) => {
  if (id === 'despair') return ['despair', 'despair-novels'];
  return [id.replace(' files', '')];
};

const tellMain = () =>
  window.electron?.ipcRenderer.sendMessage(
    'anizone-address',
    originOf('anizone'),
  );

/** Never rejects: what is known stays when it can't be had. */
export async function lookForAddresses() {
  try {
    const res = await fetch(LIST, {
      cache: 'no-cache',
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!res.ok) return;
    const ids = Object.keys(HOMES) as Home[];
    const next = readList(await res.json());
    const moved = ids.filter((id) => (next[id] ?? HOMES[id]) !== originOf(id));
    if (!moved.length) return;
    addresses.set(next);
    tellMain();
    moved.flatMap(listsOf).forEach(forgetLists);
  } catch (error) {
    console.error(error);
  }
}

let first: Promise<void> | undefined;
/** The first look, which is only one however many wait for it */
export function firstAddresses() {
  first ??= whenOnline().then(lookForAddresses);
  return first;
}

/** Mounted once */
export function useAddresses() {
  useEffect(() => {
    tellMain();
    firstAddresses();
    const timer = setInterval(() => {
      if (online.get()) lookForAddresses();
    }, EVERY);
    return () => clearInterval(timer);
  }, []);
}
