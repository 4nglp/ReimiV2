import { useEffect } from 'react';
import { askCloud, hasCloud } from './cloud';
import { Presence, reported } from './discord';
import { entryAt } from './entryLink';
import { load } from './load';
import { online } from './online';
import { problemOf } from './people';
import createSignal from './signal';
import { cloudUser, publicPage } from './store';
import { suitable } from '../ext/atsumaru';

/** What someone watches or reads right now */
export type Doing = {
  kind: 'watching' | 'reading';
  title: string;
  path: string;
  /** "Episode 5" */
  note: string;
};

/** Those one follows who have the app open, by username */
export const around = createSignal<Map<string, Doing | null>>(new Map());

/** Another one when someone followed, or recommended something */
export const news = createSignal('');

/** Another one when somebody wrote, see `lib/chat.ts` */
export const chatMark = createSignal('');

/** Those who just came online; not who already was when the app opened */
export const arrivals = createSignal<string[]>([]);

/** Undefined for those who aren't, or don't want it to be seen */
export function useStatus(username: string) {
  return around.use().get(username);
}

const text = (value: unknown, most: number) =>
  typeof value === 'string' ? value.slice(0, most) : '';

/** As others sent it, so anything could be in it */
export function readAround(rows: unknown) {
  const all = new Map<string, Doing | null>();
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const username = text(row?.username, 20);
    if (!username) return;
    const { kind, title, path, note } = row.doing ?? {};
    const page = typeof path === 'string' ? entryAt(path) : undefined;
    const known = page && text(title, 200);
    all.set(
      username,
      known && (kind === 'watching' || kind === 'reading')
        ? { kind, title: known, path: page, note: text(note, 60) }
        : null,
    );
  });
  return all;
}

export const newsIn = (rows: unknown, which: 'news' | 'chat' = 'news') =>
  text(Array.isArray(rows) ? rows[0]?.[which] : '', 40);

/** Without how far it is: that would be another thing with every page. */
export function doingOf(presence: Presence | null): Doing | null {
  if (!presence || presence.kind === 'browsing') return null;
  const { kind, title, label = '', path = '' } = presence;
  const page = entryAt(path);
  if (!page || !title) return null;
  const note = label.replace(/ \(paused\)$/, '').replace(/ \([\d\s/%]+\)$/, '');
  return { kind, title, path: page, note };
}

/** Whoever looks may be young, whatever this account's own settings are. */
async function forAll(doing: Doing | null) {
  const id = doing?.path.match(/^\/atsumaru\/manga\/(.+)$/)?.[1];
  if (!id) return doing;
  try {
    const fine = await load(`suitable:${id}`, () => suitable([id]));
    return fine.has(id) ? doing : null;
  } catch {
    return null;
  }
}

const shows = () => {
  const mine = publicPage.get();
  return !!mine?.listed && mine.shows.includes('online');
};

/** The database takes someone for gone after 130 seconds. */
const LOOK_EVERY = 45_000;
/** Going from one chapter to the next is one change. */
const SETTLES = 2_500;

/** Mounted once: says that one is here, and asks who else is */
export function usePresence() {
  const user = cloudUser.use();
  const id = user && !user.expired ? user.id : '';
  const isOnline = online.use();
  const visible = !!publicPage.use()?.shows.includes('online');
  useEffect(() => {
    if (!hasCloud || !id || !isOnline) {
      around.set(new Map());
      news.set('');
      chatMark.set('');
      return undefined;
    }
    let active = true;
    let answered = Date.now();
    let turn = 0;
    let before: Set<string> | undefined;
    const look = async () => {
      turn += 1;
      const mine = turn;
      try {
        // Nothing of it leaves the computer where it isn't shown.
        const doing = shows() ? await forAll(doingOf(reported.get())) : null;
        // Another began while the title was looked up.
        if (mine !== turn || !active) return;
        const rows = await askCloud<unknown>('/rest/v1/rpc/here', { doing });
        if (mine !== turn || !active) return;
        answered = Date.now();
        const here = readAround(rows);
        const came = before
          ? [...here.keys()].filter((name) => !before!.has(name))
          : [];
        before = new Set(here.keys());
        around.set(here);
        news.set(newsIn(rows));
        chatMark.set(newsIn(rows, 'chat'));
        if (came.length) arrivals.set(came);
      } catch (error) {
        // The database may not know of it yet.
        if (problemOf(error) !== 'missing') console.error(error);
        if (active && Date.now() - answered > 3 * LOOK_EVERY) {
          around.set(new Map());
        }
      }
    };
    look();
    const timer = setInterval(look, LOOK_EVERY);
    let soon: ReturnType<typeof setTimeout> | undefined;
    let last = JSON.stringify(doingOf(reported.get()));
    const stop = reported.subscribe(() => {
      const now = JSON.stringify(doingOf(reported.get()));
      if (now === last) return;
      last = now;
      clearTimeout(soon);
      if (shows()) soon = setTimeout(look, SETTLES);
    });
    const onClose = () => {
      if (shows()) {
        askCloud('/rest/v1/rpc/gone', {}, true).catch(() => {});
      }
    };
    window.addEventListener('beforeunload', onClose);
    return () => {
      active = false;
      stop();
      clearInterval(timer);
      clearTimeout(soon);
      window.removeEventListener('beforeunload', onClose);
    };
  }, [id, isOnline, visible]);
}
