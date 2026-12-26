import { useEffect } from 'react';
import { logOut as leaveAniList } from './account';
import { askCloud, enter, hasCloud, leave, signIn } from './cloud';
import { doubt, online } from './online';
import createSignal from './signal';
import {
  Synced,
  banners,
  categories,
  cloudUser,
  favorites,
  library,
  me,
  posters,
  prefs,
  progress,
  synced,
  watching,
} from './store';
import {
  Items,
  KINDS,
  isKnown,
  itemsHere,
  merge,
  partsOf,
  putHere,
  same,
} from './syncRules';

/** Changes go together this long after the first; a video makes many. */
const SETTLES = 30_000;
/** How often it looks for what other computers changed */
const LOOK_EVERY = 5 * 60_000;
const SOON = 20_000;
/** The most the database gives, and takes, at once */
const PAGE = 1000;
const AT_ONCE = 200;
/** Something saved while the last look went on may have been missed. */
const OVERLAP = 60_000;
/** How often to try again when others changed the same things meanwhile */
const TRIES = 4;

/** `at` is when it was last level with the account */
export const syncing = createSignal<{
  busy: boolean;
  failed: boolean;
  at?: number;
}>({ busy: false, failed: false });

type Row = {
  kind: string;
  key: string;
  value: unknown;
  rev: number;
  changed_at: string;
  added_at: string;
};

const rowId = ({ kind, key }: { kind: string; key: string }) =>
  `${kind}|${key}`;

/** What changed in the account since */
async function pull(since: string) {
  const rows = new Map<string, Row>();
  let from = since;
  for (;;) {
    const query = new URLSearchParams({
      select: 'kind,key,value,rev,changed_at,added_at',
      order: 'changed_at,kind,key',
      limit: `${PAGE}`,
      ...(from && { changed_at: `gte.${from}` }),
    });
    // eslint-disable-next-line no-await-in-loop
    const page = await askCloud<Row[]>(`/rest/v1/saved?${query}`);
    page.forEach((row) => rows.set(rowId(row), row));
    const last = page.at(-1)?.changed_at;
    if (page.length < PAGE || !last || last === from) return [...rows.values()];
    from = last;
  }
}

const nothing = (user: string): Synced => ({
  user,
  since: '',
  kinds: KINDS,
  items: {},
});

/** Puts what the account has and what is here together, on this computer */
function takeIn(before: Synced, rows: Row[]) {
  const items = { ...before.items };
  const here = itemsHere();
  const changes: Items = new Map();
  // Titles that are new here keep their order.
  const inOrder = [...rows].sort((a, b) => (a.added_at < b.added_at ? -1 : 1));
  inOrder.forEach((row) => {
    if (!isKnown(row.kind)) return;
    const id = rowId(row);
    const base = items[id];
    if (base && base.rev >= row.rev) return;
    const theirs = row.value ?? undefined;
    const mine = here.get(id);
    const merged = merge(row.kind, base?.value, mine, theirs);
    if (!same(merged, mine)) changes.set(id, merged);
    items[id] = { value: theirs, rev: row.rev };
  });
  const latest = Math.max(
    ...rows.map(({ changed_at: time }) => Date.parse(time)),
  );
  const since = rows.length
    ? new Date(latest - OVERLAP).toISOString()
    : before.since;
  if (changes.size) putHere(changes);
  if (rows.length) synced.set({ ...before, since, kinds: KINDS, items });
}

/** Sends what is different here. False when some of it was refused. */
async function push(user: string) {
  const here = itemsHere();
  const { items } = synced.get()!;
  const changed = [...new Set([...here.keys(), ...Object.keys(items)])].filter(
    (id) => !same(here.get(id), items[id]?.value),
  );
  let all = true;
  for (let i = 0; i < changed.length; i += AT_ONCE) {
    const part = changed.slice(i, i + AT_ONCE);
    // eslint-disable-next-line no-await-in-loop
    const saved = await askCloud<{ kind: string; key: string; rev: number }[]>(
      '/rest/v1/rpc/save',
      {
        changes: part.map((id) => ({
          ...partsOf(id),
          value: here.get(id) ?? null,
          rev: items[id]?.rev ?? 0,
        })),
      },
    );
    if (cloudUser.get()?.id !== user) return true;
    const now = synced.get()!;
    synced.set({
      ...now,
      items: {
        ...now.items,
        ...Object.fromEntries(
          saved.map((row) => [
            rowId(row),
            { value: here.get(rowId(row)), rev: row.rev },
          ]),
        ),
      },
    });
    if (saved.length < part.length) all = false;
  }
  return all;
}

async function run() {
  const user = cloudUser.get()?.id;
  if (!user) return;
  for (let i = 0; i < TRIES; i += 1) {
    const before = synced.get();
    const base = before?.user === user ? before : nothing(user);
    if (base !== before) synced.set(base);
    // After a refusal all of it is looked at again.
    // eslint-disable-next-line no-await-in-loop
    const rows = await pull(i > 1 || base.kinds !== KINDS ? '' : base.since);
    if (cloudUser.get()?.id !== user) return;
    takeIn(synced.get()!, rows);
    // eslint-disable-next-line no-await-in-loop
    if (await push(user)) return;
  }
  throw new Error('Others keep changing the same');
}

const canSync = () => {
  const user = cloudUser.get();
  return hasCloud && !!user && !user.expired && online.get();
};

let running: Promise<boolean> | undefined;
let lookedAt = 0;

/** Makes this computer and the account the same. False when it couldn't. */
export function syncNow() {
  if (!canSync()) return Promise.resolve(false);
  running ??= (async () => {
    lookedAt = Date.now();
    syncing.set({ ...syncing.get(), busy: true });
    try {
      await run();
      syncing.set({ busy: false, failed: false, at: Date.now() });
      return true;
    } catch (error) {
      console.error(error);
      doubt();
      syncing.set({ ...syncing.get(), busy: false, failed: true });
      return false;
    } finally {
      running = undefined;
    }
  })();
  return running;
}

/** Whether something here isn't in the account yet */
export function isAhead() {
  const items = synced.get()?.items ?? {};
  const here = itemsHere();
  return [...new Set([...here.keys(), ...Object.keys(items)])].some(
    (id) => !same(here.get(id), items[id]?.value),
  );
}

export class OtherAccount extends Error {}

/** The name of who logged in, or null when it was given up */
export async function logIn() {
  const session = await signIn();
  if (!session) return null;
  const before = synced.get();
  if (before && before.user !== session.user.id) {
    // What is here is someone else's. It isn't put into this account, and
    // only makes room for it when theirs has all of it.
    if (isAhead()) throw new OtherAccount();
    leaveAniList();
    putHere(new Map([...itemsHere().keys()].map((id) => [id, undefined])));
    synced.set(null);
  }
  enter(session);
  syncNow();
  return cloudUser.get()!.name;
}

/** Sends what is left first, so that nothing is only here */
export async function logOut() {
  await syncNow();
  leave();
  syncing.set({ busy: false, failed: false });
}

const stores = [
  library,
  favorites,
  categories,
  banners,
  posters,
  progress,
  watching,
  prefs,
  me,
];

/** Mounted once: keeps the account and this computer the same */
export function useSync() {
  useEffect(() => {
    if (!hasCloud) return undefined;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    const send = () => {
      clearTimeout(waiting);
      waiting = undefined;
      syncNow();
    };
    const changed = () => {
      if (canSync()) waiting ??= setTimeout(send, SETTLES);
    };
    // Another computer may be next, or was the last.
    const onBlur = () => waiting && send();
    const onFocus = () => {
      if (Date.now() - lookedAt > SOON) send();
    };
    const onOnline = () => online.get() && send();
    const stops = [
      ...stores.map(({ subscribe }) => subscribe(changed)),
      online.subscribe(onOnline),
    ];
    const timer = setInterval(send, LOOK_EVERY);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    send();
    return () => {
      stops.forEach((stop) => stop());
      clearTimeout(waiting);
      clearInterval(timer);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);
}
