import { RefObject, useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { say } from '../components/ui/Toast';
import { Speaker, forgetRoom } from './chat';
import { circle, isFriend } from './circle';
import { CloudError, askCloud, hasCloud } from './cloud';
import { Company, company } from './discord';
import { entryAt } from './entryLink';
import { mini } from './mini';
import { dropNotices, notify } from './notices';
import { online } from './online';
import { coverFrom, facesOf, foundOf, problemOf } from './people';
import createSignal from './signal';
import { cloudUser, notices, prefs, publicPage } from './store';
import { safeDecode } from './text';
import { playTime, watchPath } from './watching';
import { suitable } from '../ext/atsumaru';
import { Opening } from '../types';

/*
 * Watching and reading together with friends. The database keeps how it stands
 * (`party` in `setup.sql`) and is asked every second or two, as in the chat:
 * whoever plays, pauses or jumps does so for everyone, and it stops while it
 * loads for someone. Each has the video from the site themselves.
 */

export type Kind = 'watching' | 'reading';

/** What is open */
export type Entry = {
  /** Of the episode or movie, as in the player's address, or of the chapter */
  path: string;
  /** The title's page */
  series: string;
  title: string;
  /** "Episode 5" */
  label: string;
  cover: string;
  movie: boolean;
};

/** Where someone reads, when everyone goes at their own pace */
export type Doing = {
  path: string;
  label: string;
  page: number;
  total: number;
};

export type Member = Pick<Speaker, 'username' | 'name' | 'picture'> & {
  /** Otherwise only invited, or gone again */
  here: boolean;
  /** Nothing was heard of their app for a while */
  away: boolean;
  /** It hasn't loaded there, and the others wait for it */
  waited: boolean;
  doing?: Doing;
};

/** Who may do something for everyone; only the leader says so */
export type Rule = 'all' | 'leader' | 'vote';

/** What someone wants to do for everyone, if more than half say yes */
export type Vote = {
  id: string;
  by: string;
  what: string;
  place: number;
  speed: number;
  same: boolean;
  /** Of the episode or chapter it would open */
  label: string;
  yes: string[];
  no: string[];
  /** When it is over, in `performance.now()` */
  until: number;
};

export type Party = {
  id: string;
  kind: Kind;
  entry: Entry;
  /** What was pressed last; it may still wait for someone */
  playing: boolean;
  running: boolean;
  /** Seconds or the page, as it was at `heard` */
  place: number;
  heard: number;
  speed: number;
  /** Of chapters: whoever turns the page does so for everyone */
  same: boolean;
  rev: number;
  /** Whose change was the last, and what it was */
  by: string;
  change: string;
  rule: Rule;
  /** Nobody while the database doesn't know of it */
  leader: string;
  vote?: Vote;
  people: Member[];
  /** The last thing another one said */
  said?: {
    id: number;
    rev: number;
    username: string;
    name: string;
    words: string;
  };
};

export type Invite = {
  id: string;
  username: string;
  name: string;
  picture?: string;
  kind: Kind;
  entry: Entry;
  at: number;
};

/** The one that one is in */
export const party = createSignal<Party | null>(null);
/** What the others just did, said for a moment */
export const happened = createSignal<{ id: number; text: string } | null>(null);
/** Whether the panel is open, over the player or the reader */
export const panelOpen = createSignal(false);

const MOST_HERE = 6;

/* What comes from others is read as if anything could be in it. */

const textOf = (value: unknown, most: number) =>
  typeof value === 'string' ? value.slice(0, most) : '';
const numberOf = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
const partsOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const listOf = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

/** One part of an address, without a way out of it; `entryAt` has the same */
const isPart = (path: string) =>
  !!path && path.length <= 400 && !/[/\\?#%]|^\.+$/.test(path);

const kindOf = (value: unknown): Kind =>
  value === 'reading' ? 'reading' : 'watching';

export function readEntry(value: unknown, kind: Kind): Entry | null {
  const all = partsOf(value);
  const path = safeDecode(textOf(all.path, 400));
  const series = entryAt(textOf(all.series, 400)) ?? '';
  const title = textOf(all.title, 200);
  if (!isPart(path) || !title) return null;
  const isManga = series.split('/')[2] === 'manga';
  // An episode can do without its page, a chapter can't.
  if (kind === 'reading' ? !isManga : isManga) return null;
  return {
    path,
    series,
    title,
    label: textOf(all.label, 120),
    cover: coverFrom(textOf(all.cover, 600)) ?? '',
    movie: all.movie === true,
  };
}

function doingOf(value: unknown): Doing | undefined {
  const all = partsOf(value);
  const path = safeDecode(textOf(all.path, 400));
  const page = numberOf(all.page);
  const total = numberOf(all.total);
  return isPart(path) && page && total
    ? { path, label: textOf(all.label, 120), page, total }
    : undefined;
}

const RULES: Rule[] = ['all', 'leader', 'vote'];

function voteOf(value: unknown, heard: number): Vote | undefined {
  const all = partsOf(value);
  const wants = partsOf(all.change);
  const id = textOf(all.id, 40);
  const namesOf = (names: unknown) =>
    listOf(names).flatMap((name) => textOf(name, 20) || []);
  return id
    ? {
        id,
        by: textOf(all.by, 20),
        what: textOf(all.what, 10),
        place: numberOf(wants.place),
        speed: numberOf(wants.speed),
        same: wants.same === true,
        label: textOf(partsOf(wants.entry).label, 120),
        yes: namesOf(all.yes),
        no: namesOf(all.no),
        until: heard + Math.min(60, numberOf(all.left)) * 1000,
      }
    : undefined;
}

type Marked = Member & { bio: string; face: string };
type Answer = Omit<Party, 'people'> & { people: Marked[] };

export function readParty(value: unknown, heard = 0): Answer | null {
  const all = partsOf(value);
  const kind = kindOf(all.kind);
  const entry = readEntry(all.entry, kind);
  const id = textOf(all.id, 40);
  if (!id || !entry) return null;
  const said = partsOf(all.said);
  return {
    id,
    kind,
    entry,
    playing: all.playing === true,
    running: all.running === true,
    place: numberOf(all.place),
    heard,
    speed: Math.max(0.25, Math.min(4, numberOf(all.speed) || 1)),
    same: all.same === true,
    rev: numberOf(all.rev),
    by: textOf(all.by, 20),
    change: textOf(all.change, 10),
    rule: RULES.find((rule) => rule === all.rule) ?? 'all',
    leader: textOf(all.leader, 20),
    vote: voteOf(all.vote, heard),
    people: listOf(all.people).flatMap((row) => {
      const found = foundOf(row);
      if (!found.username) return [];
      const { here, away, waited, doing, face } = partsOf(row);
      return {
        ...found,
        here: here === true,
        away: away === true,
        waited: waited === true,
        doing: doingOf(doing),
        face: textOf(face, 40),
      };
    }),
    said: numberOf(said.id)
      ? {
          id: numberOf(said.id),
          rev: numberOf(said.rev),
          username: textOf(said.username, 20),
          name: textOf(said.name, 40) || textOf(said.username, 20),
          words: textOf(said.words, 400),
        }
      : undefined,
  };
}

export const readInvites = (value: unknown) =>
  listOf(value).flatMap((row) => {
    const { id, kind, entry, at, face } = partsOf(row);
    const found = foundOf(row);
    const known = readEntry(entry, kindOf(kind));
    return found.username && known && typeof id === 'string'
      ? {
          ...found,
          id,
          kind: kindOf(kind),
          entry: known,
          at: numberOf(at),
          face: textOf(face, 40),
        }
      : [];
  });

/** Where it is by now */
export const placeNow = (
  { running, place, heard, speed }: Party,
  now = performance.now(),
) => (running ? place + (Math.max(0, now - heard) / 1000) * speed : place);

/** Those it stands still for */
export const waitedFor = ({ kind, playing, people }: Party) =>
  kind === 'watching' && playing ? people.filter(({ waited }) => waited) : [];

export const openingOf = ({ title, series, cover }: Entry): Opening => ({
  title,
  coverURL: cover,
  series: series || undefined,
});

/** Where to go to be at the same */
export function addressOf(kind: Kind, { path, series, movie }: Entry) {
  if (kind === 'watching') return watchPath(movie ? 'movies/' : '', path);
  const [, source, , manga] = series.split('/');
  return `/${source}/read/${manga}/${encodeURIComponent(path)}`;
}

/** How the others are asked: "Odlan wants to …" */
export function wishOf({ kind, place, people }: Party, vote: Vote) {
  if (vote.what === 'pause') return 'pause';
  if (vote.what === 'play') return 'play';
  if (vote.what === 'speed') return `set the speed to ${vote.speed}x`;
  if (vote.what === 'entry') return `open ${vote.label || 'another one'}`;
  if (vote.what === 'same') {
    return vote.same
      ? 'turn the pages together'
      : 'let everyone read at their own pace';
  }
  if (kind === 'watching') return `go to ${playTime(vote.place)}`;
  const total = people.find((one) => one.username === vote.by)?.doing?.total;
  if (total && vote.place > total) return 'finish the chapter';
  // A novel's pages are its paragraphs, which nobody counts.
  return `turn ${vote.place < place ? 'back ' : ''}to page ${vote.place}`;
}

/** Those who are there too, for Discord; nobody sees the whole number there */
export function companyOf(now: Party | null, me: string): Company | null {
  const names = (now?.people ?? [])
    .filter(({ here, username }) => here && username !== me)
    .map(({ name }) => name);
  return now && names.length
    ? { id: now.id.slice(0, 8), kind: now.kind, names, most: MOST_HERE }
    : null;
}

/** What to say of it, when somebody else did something */
export function newsOf(before: Party, now: Party, me: string) {
  const nameOf = (username: string) =>
    now.people.find((one) => one.username === username)?.name ?? username;
  const wasHere = new Set(
    before.people.filter(({ here }) => here).map(({ username }) => username),
  );
  const isHere = new Set(
    now.people.filter(({ here }) => here).map(({ username }) => username),
  );
  const came = [...isHere].filter((one) => one !== me && !wasHere.has(one));
  const left = [...wasHere].filter((one) => one !== me && !isHere.has(one));
  if (came.length) return `${came.map(nameOf).join(', ')} joined`;
  if (left.length) {
    const gone = `${left
      .map((one) => before.people.find((p) => p.username === one)!.name)
      .join(', ')} left`;
    if (now.rule === 'all' || now.leader === before.leader) return gone;
    return `${gone}, ${now.leader === me ? 'you lead' : `${nameOf(now.leader)} leads`} now`;
  }
  if (before.vote && !now.vote && now.rev === before.rev) {
    return "The vote didn't pass";
  }
  if (now.rev <= before.rev || !now.by || now.by === me) return '';
  const who = nameOf(now.by);
  if (now.change === 'rule') {
    if (now.rule === 'vote') return 'Everything is voted on now';
    return now.rule === 'leader'
      ? `Only ${who} is in control now`
      : 'Everyone is in control now';
  }
  if (now.change === 'pause') return `${who} paused`;
  if (now.change === 'play') return `${who} pressed play`;
  if (now.change === 'speed') return `${who} set the speed to ${now.speed}x`;
  if (now.change === 'entry') return `${who} opened ${now.entry.label}`;
  if (now.change === 'same') {
    return now.same
      ? `${who} turns the pages for everyone now`
      : `${who} let everyone read at their own pace`;
  }
  // With the pages turned for all, that would be said all the time.
  if (now.change === 'place' && now.kind === 'watching') {
    return `${who} went to ${playTime(now.place)}`;
  }
  return '';
}

export function problemWith(error: unknown) {
  const text = error instanceof CloudError ? error.message : '';
  if (text.includes('party:private')) return 'Your profile has to be public.';
  if (text.includes('party:friends')) return "You aren't friends any more.";
  if (text.includes('party:full')) {
    return `At most ${MOST_HERE} can be there.`;
  }
  if (problemOf(error) === 'missing') return "This isn't available yet.";
  return "That didn't work. Try again in a minute.";
}

/* How it stands */

const rpc = <T>(name: string, args: Record<string, unknown> = {}) =>
  askCloud<T>(`/rest/v1/rpc/${name}`, args);

/** What this computer says of itself */
let mine: { path: string; ready: boolean; doing: Doing | null } = {
  path: '',
  ready: false,
  doing: null,
};
/** Goes up with every change made here: what was asked before it is old */
let changes = 0;
/** Those that weren't answered yet */
let sending = 0;
let count = 0;
let lastHeard = 0;

const myName = () => publicPage.get()?.username ?? '';

function tell(text: string) {
  if (!text) return;
  count += 1;
  happened.set({ id: count, text });
}

/** Takes what the database answered, if it is for what one is in */
async function take(value: unknown, askedAt: number) {
  const now = performance.now();
  // It was so about halfway through.
  const answer = readParty(value, now - (now - askedAt) / 2);
  if (!answer) return null;
  const people = await facesOf(answer.people);
  lastHeard = Date.now();
  return { ...answer, people } as Party;
}

function set(next: Party) {
  const before = party.get();
  party.set(next);
  if (before?.id === next.id) tell(newsOf(before, next, myName()));
}

function end(text = '') {
  const was = party.get();
  changes += 1;
  party.set(null);
  panelOpen.set(false);
  happened.set(null);
  forgetRoom();
  if (was && text) say(text);
}

const isOut = (error: unknown) =>
  error instanceof CloudError && error.status === 401;
/** Without an answer for so long one goes on alone. */
const LOST_AFTER = 60_000;

let beating: Promise<void> | undefined;
let beatAgain = false;

async function beatOnce() {
  const now = party.get();
  if (!now) return;
  const before = changes;
  const askedAt = performance.now();
  try {
    const value = await rpc<unknown>('party', mine);
    const next = await take(value, askedAt);
    if (before !== changes || sending) return;
    if (next) set(next);
    else end('It is over');
  } catch (error) {
    if (before !== changes) return;
    if (isOut(error)) end();
    else if (Date.now() - lastHeard > LOST_AFTER) {
      end('The connection to the others was lost');
    }
  }
}

/** Says that one is there and asks how it stands */
function beat(): Promise<void> {
  if (beating) {
    beatAgain = true;
    return beating;
  }
  beating = beatOnce().finally(() => {
    beating = undefined;
    if (!beatAgain) return;
    beatAgain = false;
    beat();
  });
  return beating;
}

/** What has loaded here, or where one is; the others hear of it at once */
export function report(next: typeof mine) {
  const isNew = next.path !== mine.path || next.ready !== mine.ready;
  mine = next;
  if (isNew && party.get()) beat();
}

const isHere = ({ here, away }: Member) => here && !away;

/** Whether what one does here is so for everyone at once */
export function isFree(now: Party, me: string) {
  if (now.rule === 'leader') return now.leader === me;
  // Alone there is nobody to ask.
  return now.rule === 'all' || now.people.filter(isHere).length < 2;
}
export const decides = () => {
  const now = party.get();
  return !now || isFree(now, myName());
};
/** Whether it isn't even for one to ask */
export const isLed = () => {
  const now = party.get();
  return !!now && now.rule === 'leader' && now.leader !== myName();
};
/** What one asked the others for, if they haven't answered */
export const myWish = () => {
  const vote = party.get()?.vote;
  return vote?.by === myName() ? vote : undefined;
};

type Change = {
  playing?: boolean;
  place?: number;
  speed?: number;
  same?: boolean;
  entry?: Entry;
  rule?: Rule;
};

/** What is on its way to the others to be voted on */
let asking: Change | undefined;
/** Where one wants to go, if they haven't answered yet */
export function wishedPlace() {
  if (asking?.place !== undefined) return asking.place;
  const wish = myWish();
  return wish?.what === 'place' ? wish.place : undefined;
}

/** Says that the leader has to do it, for what someone pressed */
function sayWhoLeads({ leader, people }: Party) {
  const name = people.find(({ username }) => username === leader)?.name;
  tell(`Only ${name ?? leader} is in control`);
}

/** Asks the database for something and takes its answer, without guessing it */
async function ask(name: string, args: Record<string, unknown>) {
  changes += 1;
  const turn = changes;
  sending += 1;
  try {
    const askedAt = performance.now();
    const next = await take(await rpc(name, args), askedAt);
    if (turn !== changes) return;
    if (next) set(next);
    else end('It is over');
  } catch (error) {
    console.error(error);
  } finally {
    sending -= 1;
  }
}

/** Yes or no to what is being voted on; a no to one's own takes it back */
export async function castVote(yes: boolean) {
  const now = party.get();
  if (now?.vote) await ask('party_vote', { wanted: now.vote.id, yes });
}

export const setRule = (rule: Rule) =>
  ask('party_change', { change: { rule } });

/**
 * For everyone. Here it is so at once, unless the others have to say yes to it
 * first, or only the leader may.
 */
export async function change(by: Change) {
  const now = party.get();
  if (!now) return;
  if (!isFree(now, myName())) {
    if (now.rule === 'leader') sayWhoLeads(now);
    else {
      const other = now.vote?.by !== myName() && now.vote;
      asking = by;
      await ask('party_change', { change: by });
      if (asking === by) asking = undefined;
      const after = party.get()?.vote;
      if (other && after?.id === other.id && !after.yes.includes(myName())) {
        tell('One vote at a time');
      }
    }
    return;
  }
  changes += 1;
  const turn = changes;
  const opens = !!by.entry && by.entry.path !== now.entry.path;
  const playing = opens || (by.playing ?? now.playing);
  const here = performance.now();
  party.set({
    ...now,
    entry: by.entry ?? now.entry,
    place: by.place ?? (opens ? 0 : placeNow(now, here)),
    heard: here,
    playing,
    running: playing && !opens && !waitedFor({ ...now, playing }).length,
    speed: by.speed ?? now.speed,
    same: by.same ?? now.same,
  });
  sending += 1;
  try {
    const askedAt = performance.now();
    const next = await take(await rpc('party_change', { change: by }), askedAt);
    // What was done after it has an answer of its own.
    if (turn !== changes) return;
    if (next) party.set(next);
    else end('It is over');
  } catch (error) {
    console.error(error);
  } finally {
    sending -= 1;
  }
}

/** Begins one with what is open here. What went wrong, or nothing */
export async function start(
  kind: Kind,
  entry: Entry,
  { place = 0, speed = 1, playing = true } = {},
) {
  changes += 1;
  try {
    const askedAt = performance.now();
    const next = await take(
      await rpc('party_open', { kind, entry, place, speed, playing }),
      askedAt,
    );
    if (!next) return "This one can't be shared.";
    forgetRoom();
    party.set(next);
    return '';
  } catch (error) {
    console.error(error);
    return problemWith(error);
  }
}

/** Atsumaru's titles for adults aren't sent to anyone, nor taken. */
export async function isForAll({ series }: Entry) {
  const id = series.match(/^\/atsumaru\/manga\/(.+)$/)?.[1];
  return !id || (await suitable([id])).has(id);
}

export async function invite(username: string) {
  try {
    const askedAt = performance.now();
    const next = await take(
      await rpc('party_invite', { wanted: username }),
      askedAt,
    );
    if (next) party.set(next);
    return next ? '' : 'It is over.';
  } catch (error) {
    console.error(error);
    return problemWith(error);
  }
}

/** Who has nothing of it open any more isn't there. */
const ARRIVES = 8_000;
const LEAVES = 1_200;
let leaving: ReturnType<typeof setTimeout> | undefined;

/** What one was asked to come to */
export const invites = createSignal<Invite[]>([]);

/** Comes too. Where to go, or why it isn't possible */
export async function join(
  id: string,
): Promise<{ path: string; state: Opening } | { problem: string }> {
  changes += 1;
  try {
    const askedAt = performance.now();
    const next = await take(await rpc('party_join', { wanted: id }), askedAt);
    if (!next) return { problem: 'over' };
    if (!(await isForAll(next.entry))) {
      rpc('party_leave').catch(() => {});
      return { problem: 'over' };
    }
    forgetRoom();
    party.set(next);
    clearTimeout(leaving);
    // eslint-disable-next-line no-use-before-define
    leaving = setTimeout(leave, ARRIVES);
    dropNotices((one) => one.id === `party:${id}`);
    invites.set(invites.get().filter((one) => one.id !== id));
    // Each reads on their own, so it is where the others are by now.
    const other = next.people.find(
      ({ here, doing, username }) => here && doing && username !== myName(),
    )?.doing;
    const entry =
      next.kind === 'reading' && !next.same && other
        ? { ...next.entry, path: other.path }
        : next.entry;
    return { path: addressOf(next.kind, entry), state: openingOf(entry) };
  } catch (error) {
    console.error(error);
    return { problem: problemWith(error) };
  }
}

export function leave() {
  if (!party.get()) return;
  end();
  rpc('party_leave').catch(console.error);
}

/** Opens what the others have open again; `useTogether` knows the way */
let goBack: ((id: string) => void) | undefined;

/** While the player or the reader is open; closing it leaves */
export function useAttend(kind: Kind) {
  useEffect(() => {
    clearTimeout(leaving);
    return () => {
      panelOpen.set(false);
      if (party.get()?.kind !== kind) return;
      clearTimeout(leaving);
      leaving = setTimeout(() => {
        const was = party.get();
        if (!was) return;
        leave();
        const others = was.people.filter(
          ({ here, username }) => here && username !== myName(),
        );
        if (others.length) {
          say(`You left ${others.map(({ name }) => name).join(', ')}`, {
            label: 'Go back',
            run: () => goBack?.(was.id),
          });
        }
      }, LEAVES);
    };
  }, [kind]);
}

/* Mounted once */

const BEAT = { watching: 1000, reading: 2000 };
const LOOK_EVERY = 15_000;

async function lookForInvites() {
  const rows = readInvites(await rpc<unknown>('party_invites'));
  return (await facesOf(rows)) as Invite[];
}

export function useTogether() {
  const user = cloudUser.use();
  const id = user && !user.expired ? user.id : '';
  const isOnline = online.use();
  const isListed = !!publicPage.use()?.listed;
  const hasFriends = !!circle.use()?.people.some(isFriend);
  const now = party.use();
  const told = useRef(new Map<string, number>());

  // It is another one on every page.
  const go = useNavigate();
  const navigate = useRef(go);
  navigate.current = go;
  useEffect(() => {
    goBack = (to) => navigate.current(`/together/${to}`);
    return () => {
      goBack = undefined;
    };
  }, []);

  useEffect(() => {
    if (!id) end();
    invites.set([]);
    told.current.clear();
  }, [id]);

  // The mini player has no room to ask in.
  const voteId = now?.vote?.id;
  useEffect(() => {
    const state = party.get();
    const asked = state?.vote;
    if (!state || !asked || asked.by === myName() || !mini.get()) return;
    const who = state.people.find(({ username }) => username === asked.by);
    say(`${who?.name ?? asked.by} wants to ${wishOf(state, asked)}`, {
      label: 'Yes',
      run: () => {
        if (party.get()?.vote?.id === voteId) castVote(true);
      },
    });
  }, [voteId]);

  const there = JSON.stringify(companyOf(now, myName()));
  useEffect(() => company.set(JSON.parse(there)), [there]);

  const kind = now?.kind;
  const open = now?.id;
  useEffect(() => {
    if (!open || !kind) return undefined;
    lastHeard = Date.now();
    beat();
    const timer = setInterval(beat, BEAT[kind]);
    return () => clearInterval(timer);
  }, [open, kind]);

  useEffect(() => {
    const onClose = () => {
      if (party.get()) askCloud('/rest/v1/rpc/party_leave', {}, true);
    };
    window.addEventListener('beforeunload', onClose);
    return () => window.removeEventListener('beforeunload', onClose);
  }, []);

  useEffect(() => {
    if (!hasCloud || !id || !isOnline || !isListed || !hasFriends) {
      return undefined;
    }
    let active = true;
    let isMissing = false;
    const look = async () => {
      if (isMissing) return;
      try {
        const all = await lookForInvites();
        if (!active) return;
        invites.set(all);
        dropNotices(
          ({ id: key, kind: of }) =>
            of === 'together' && !all.some((one) => `party:${one.id}` === key),
        );
        all.forEach(({ id: of, username, name, kind: what, entry, at }) => {
          const key = `party:${of}`;
          if ((told.current.get(of) ?? 0) >= at) return;
          told.current.set(of, at);
          // It was said before a restart.
          if (notices.get().some((one) => one.id === key && one.at > at)) {
            return;
          }
          if (!prefs.get().notifyTogether) return;
          notify({
            id: key,
            kind: 'together',
            title: name,
            note: what === 'watching' ? 'Watch together' : 'Read together',
            text: [entry.title, entry.label].filter(Boolean).join(', '),
            path: `/together/${of}`,
            username,
            user: id,
          });
        });
      } catch (error) {
        // The database may not know of it yet.
        isMissing = problemOf(error) === 'missing';
        if (!isMissing) console.error(error);
      }
    };
    look();
    const timer = setInterval(look, LOOK_EVERY);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [id, isOnline, isListed, hasFriends]);
}

/* The player */

/** Seconds apart that the speed makes up for, and from which on it jumps */
const CLOSE = 0.12;
const FAR = 1;
/** Much faster or slower would be heard. */
const MOST_FASTER = 0.1;
/** It stops for a moment all the time while it loads. */
const STALLS = 600;

/** How fast to play to be at the same place as the others soon */
export function paceTo(behind: number, speed: number) {
  if (Math.abs(behind) < CLOSE) return speed;
  const by = Math.max(-MOST_FASTER, Math.min(MOST_FASTER, behind * 0.25));
  return speed * (1 + by);
}

/** Keeps a video where the others are */
export function useWatchTogether({
  t,
  video,
  embedded,
  onEntry,
}: {
  t: string;
  video: RefObject<HTMLVideoElement>;
  /** In a player of its own, which can't be told anything */
  embedded: boolean;
  onEntry: (entry: Entry) => void;
}) {
  const all = party.use();
  const now = all?.kind === 'watching' ? all : null;
  useAttend('watching');

  const path = now?.entry.path;
  const before = useRef('');
  const go = useRef(onEntry);
  go.current = onEntry;
  useEffect(() => {
    const was = before.current;
    before.current = path ?? '';
    const open = party.get();
    if (!path || path === t || !open) return undefined;
    if (was && was !== path) {
      go.current(open.entry);
      return undefined;
    }
    // Something else was opened here.
    const timer = setTimeout(leave, LEAVES);
    return () => clearTimeout(timer);
  }, [path, t]);

  const latest = useRef({ t, embedded });
  latest.current = { t, embedded };
  const isIn = !!now;
  useEffect(() => {
    if (!isIn) return undefined;
    let stalledAt = 0;
    const tick = () => {
      const state = party.get();
      const el = video.current;
      const { t: here, embedded: isApart } = latest.current;
      if (!state) return;
      const has = !!el && !el.seeking && (el.readyState >= 3 || el.ended);
      if (has) stalledAt = 0;
      else stalledAt ||= Date.now();
      const ready =
        isApart || has || (mine.ready && Date.now() - stalledAt < STALLS);
      report({ path: here, ready, doing: null });
      if (!el || isApart || el.readyState < 1 || state.entry.path !== here) {
        return;
      }
      const wanted = placeNow(state);
      const target = el.duration ? Math.min(wanted, el.duration) : wanted;
      const isOver = !!el.duration && target >= el.duration - 0.4;
      const behind = target - el.currentTime;
      if (!state.running) {
        if (!el.paused) el.pause();
        if (Math.abs(behind) > 0.3 && !el.seeking) el.currentTime = target;
        return;
      }
      if (isOver && (el.ended || el.currentTime >= el.duration - 0.4)) return;
      if (Math.abs(behind) > FAR && !el.seeking) el.currentTime = target;
      const pace = paceTo(Math.abs(behind) > FAR ? 0 : behind, state.speed);
      if (Math.abs(el.playbackRate - pace) > 0.004) el.playbackRate = pace;
      if (el.paused) el.play().catch(() => {});
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [isIn, video]);

  /** The keys of a keyboard or headphones */
  useEffect(() => {
    if (!isIn) return undefined;
    const { mediaSession } = navigator;
    const press = (playing: boolean) => () =>
      change({ playing, place: video.current?.currentTime });
    mediaSession.setActionHandler('play', press(true));
    mediaSession.setActionHandler('pause', press(false));
    return () => {
      mediaSession.setActionHandler('play', null);
      mediaSession.setActionHandler('pause', null);
    };
  }, [isIn, video]);

  const toggle = useCallback(() => {
    const state = party.get();
    const el = video.current;
    if (!state || !el) return;
    if (el.ended) change({ playing: true, place: 0 });
    else change({ playing: !state.playing, place: el.currentTime });
  }, [video]);

  return { now, toggle };
}

/* The reader */

/** What one turns to for the others isn't sent back to them. */
const ECHO = 1_200;
const SETTLES = 200;
/** Nobody is asked about every page that one only passes. */
const ASKS_AFTER = 600;

/** Says where one reads, and turns the pages with the others if they want to */
export function useReadTogether({
  path,
  label,
  page,
  total,
  onPage,
}: {
  path: string;
  label: string;
  page: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const all = party.use();
  const now = all?.kind === 'reading' ? all : null;
  const isIn = !!now;
  useEffect(() => {
    if (!isIn) return;
    report({
      path,
      ready: true,
      doing: { path, label, page: Math.min(page, total), total },
    });
  }, [isIn, path, label, page, total]);

  const same = !!now?.same && now.entry.path === path;
  const turn = useRef(onPage);
  turn.current = onPage;
  const at = useRef(page);
  at.current = page;
  const quietUntil = useRef(0);
  const first = useRef(true);
  const rev = now?.rev;
  useEffect(() => {
    const state = party.get();
    if (!same || !state) return;
    const isMine = state.by === myName() && !first.current;
    first.current = false;
    const to = Math.max(1, Math.min(total + 1, Math.round(state.place)));
    if (isMine || to === at.current) return;
    quietUntil.current = Date.now() + ECHO;
    turn.current(to);
  }, [same, rev, total]);

  useEffect(() => {
    if (!same) return undefined;
    // One may look around, and is brought along when the leader turns a page.
    if (isLed()) return undefined;
    const timer = setTimeout(
      async () => {
        const state = party.get();
        if (!state || Date.now() <= quietUntil.current) return;
        const wish = myWish();
        if (Math.round(state.place) === page) {
          // Turned back before they answered
          if (wish?.what === 'place') castVote(false);
          return;
        }
        if (wish?.what === 'place' && wish.place === page) return;
        await change({ place: page });
        // Something else is being voted on.
        const after = party.get();
        if (after && !decides() && !myWish() && after.place !== page) {
          quietUntil.current = Date.now() + ECHO;
          turn.current(Math.max(1, Math.round(after.place)));
        }
      },
      decides() ? SETTLES : ASKS_AFTER,
    );
    return () => clearTimeout(timer);
  }, [same, page]);

  // Whoever asked is there already, and goes back if the others don't want to.
  const wished = useRef(0);
  const voteId = now?.vote?.id;
  useEffect(() => {
    const state = party.get();
    const wish = myWish();
    if (!same || !state) wished.current = 0;
    else if (wish) wished.current = wish.what === 'place' ? state.rev : 0;
    else {
      const to = Math.max(1, Math.round(state.place));
      if (wished.current === state.rev && to !== at.current) {
        quietUntil.current = Date.now() + ECHO;
        turn.current(to);
      }
      wished.current = 0;
    }
  }, [same, voteId]);
  return now;
}

/** Around both readers: goes to the chapter that is turned to for everyone */
export function useChapterTogether({
  series,
  path,
  onEntry,
}: {
  series: string;
  path: string;
  onEntry: (entry: Entry) => void;
}) {
  const all = party.use();
  const now = all?.kind === 'reading' ? all : null;
  useAttend('reading');
  const go = useRef(onEntry);
  go.current = onEntry;
  const isIn = !!now;
  const isOther = !!now && now.entry.series !== series;
  const wanted = now?.same ? now.entry.path : undefined;
  useEffect(() => {
    if (!isIn) return undefined;
    if (isOther) {
      // Something else was opened here.
      const timer = setTimeout(leave, LEAVES);
      return () => clearTimeout(timer);
    }
    const open = party.get();
    if (wanted && open && wanted !== path) go.current(open.entry);
    return undefined;
  }, [isIn, isOther, wanted, path]);
}

/** Whether a key is for something in the panel, and not for what is under it */
export const isForPanel = ({ target }: Event) =>
  target instanceof Element &&
  !!target.parentElement?.closest('[data-together]');
