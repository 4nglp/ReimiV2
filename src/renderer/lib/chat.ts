import { useCallback, useEffect, useRef, useState } from 'react';
import { say } from '../components/ui/Toast';
import { blockChanges } from './circle';
import { CloudError, askCloud, faceURL, hasCloud } from './cloud';
import { dropNotices, notify } from './notices';
import { online } from './online';
import { Found, facesOf, foundOf, problemOf } from './people';
import { chatMark } from './presence';
import createSignal from './signal';
import { Notice, cloudUser, notices, prefs } from './store';

/* One room for everyone, and one for every two friends. An open room asks for
   what changed since the last time; of what is said only the notification of
   a message that wasn't read yet is kept on the computer. */

/** `setup.sql` has the same. */
export const MOST_WORDS = 500;

export type Speaker = Found & {
  mod: boolean;
  /** The most special of their titles */
  title: string;
  /** They made it themselves */
  ownTitle: boolean;
  /** Where Discord finds a picture of their own */
  pictureURL?: string;
};

/** What a message answers; only its number once that is gone */
export type Reply = {
  id: number;
  username?: string;
  name?: string;
  words?: string;
};

export type Message = {
  id: number;
  username: string;
  words: string;
  at: number;
  reply?: Reply;
  /* Only in the room of everyone */
  /** The usernames of those who are named with @ */
  mentions?: string[];
  /** Names or answers whoever looks */
  forMe?: boolean;
};

/** Why one can't write there */
export type Refusal = 'private' | 'friends' | 'muted';

export type Room = {
  /** The oldest first */
  messages: Message[];
  people: Record<string, Speaker>;
  /** What came after it is asked for next */
  rev: number;
  /** There are older ones */
  more: boolean;
  /** Who the other one is; nobody in the room of everyone */
  other?: Speaker;
  refusal?: Refusal;
  /** How long one can't write */
  until?: number;
  /** Whether one is a moderator */
  mod: boolean;
};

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

/** With the mark of a picture of their own, which comes apart */
type Marked = Speaker & { face: string };

function speakersOf(rows: unknown): Marked[] {
  return listOf(rows).flatMap((row) => {
    const found = foundOf(row);
    const { mod, title, ownTitle, face } = partsOf(row);
    if (!found.username) return [];
    return {
      ...found,
      mod: mod === true,
      title: textOf(title, 24),
      ownTitle: ownTitle === true,
      face: textOf(face, 40),
      pictureURL: faceURL(face),
    };
  });
}

export type Answer = {
  messages: Message[];
  /** Those that were deleted */
  gone: number[];
  people: Marked[];
  other?: Marked;
  rev: number;
  /** Not said with what is new */
  more?: boolean;
  refusal?: Refusal;
  until?: number;
  mod: boolean;
};

/** So much of the newest message comes with a list of chats. */
const MOST_SENT = 120;

function replyOf(value: unknown): Reply | undefined {
  const { id, username, name, words } = partsOf(value);
  if (!numberOf(id)) return undefined;
  const who = textOf(username, 20);
  return who
    ? {
        id: numberOf(id),
        username: who,
        name: textOf(name, 40) || who,
        words: textOf(words, 400),
      }
    : { id: numberOf(id) };
}

const REFUSALS: string[] = ['private', 'friends', 'muted'] as Refusal[];

/** `null` when there is nobody of that name, or not for whoever asks */
export function readAnswer(value: unknown): Answer | null {
  if (!value) return null;
  const all = partsOf(value);
  const rows = listOf(all.messages).map(partsOf);
  const [other] = speakersOf([all.with]);
  const refusal = textOf(all.refusal, 20);
  return {
    messages: rows
      .filter((row) => row.gone !== true)
      .map(({ id, username, words, at, reply, mentions, forMe }) => ({
        id: numberOf(id),
        username: textOf(username, 20),
        words: textOf(words, 2 * MOST_WORDS),
        at: numberOf(at),
        reply: replyOf(reply),
        mentions: listOf(mentions).map((one) => textOf(one, 20)),
        forMe: forMe === true,
      }))
      .filter(({ id, username, words }) => id && username && words),
    gone: rows.filter((row) => row.gone === true).map(({ id }) => numberOf(id)),
    people: speakersOf(all.people),
    other,
    rev: numberOf(all.rev),
    more: typeof all.more === 'boolean' ? all.more : undefined,
    refusal: REFUSALS.includes(refusal) ? (refusal as Refusal) : undefined,
    until: numberOf(all.until) || undefined,
    mod: all.mod === true,
  };
}

type Known = Omit<Answer, 'people' | 'other'> & {
  people: Speaker[];
  other?: Speaker;
};

/** Puts what is new, or what is older, to what is there */
export function joined(room: Room | undefined, answer: Known): Room {
  const byId = new Map((room?.messages ?? []).map((one) => [one.id, one]));
  answer.messages.forEach((one) => byId.set(one.id, one));
  answer.gone.forEach((id) => byId.delete(id));
  const gone = new Set(answer.gone);
  return {
    messages: [...byId.values()]
      .sort((a, b) => a.id - b.id)
      // What was deleted isn't said over the answers to it either.
      .map((one) =>
        one.reply && gone.has(one.reply.id)
          ? { ...one, reply: { id: one.reply.id } }
          : one,
      ),
    people: {
      ...room?.people,
      ...Object.fromEntries(answer.people.map((one) => [one.username, one])),
    },
    rev: Math.max(room?.rev ?? 0, answer.rev),
    more: answer.more ?? room?.more ?? false,
    other: answer.other ?? room?.other,
    refusal: answer.refusal,
    until: answer.until,
    mod: answer.mod,
  };
}

/* Naming someone with @ */

/** `chat_send` in `setup.sql` finds them the same way. */
const NAMED = /(?<![A-Za-z0-9_.@])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_])/g;

/** The words, with those who are named in them apart */
export function namedIn({ words, mentions = [] }: Message) {
  const parts: { text: string; username?: string }[] = [];
  let from = 0;
  [...words.matchAll(NAMED)].forEach(({ 0: text, 1: name, index = 0 }) => {
    const username = name.toLowerCase();
    if (!mentions.includes(username)) return;
    if (index > from) parts.push({ text: words.slice(from, index) });
    parts.push({ text, username });
    from = index + text.length;
  });
  if (from < words.length) parts.push({ text: words.slice(from) });
  return parts;
}

/** What is being typed after an @, up to the cursor */
export function typedName(words: string, cursor: number) {
  const found = words
    .slice(0, cursor)
    .match(/(?:^|[^A-Za-z0-9_.@])@([A-Za-z0-9_]{0,20})$/);
  return found && { query: found[1], from: cursor - found[1].length };
}

type Named = Pick<Found, 'username' | 'name' | 'picture'>;
const MOST_NAMES = 6;

/** Whom it may become: those whose username begins so, then by their name */
export function suggestNames<T extends Named>(
  query: string,
  people: T[],
  me: string,
) {
  const wanted = query.toLowerCase();
  const all = [
    ...new Map(people.map((one) => [one.username, one])).values(),
  ].filter(({ username }) => username !== me);
  const byUsername = all.filter(({ username }) => username.startsWith(wanted));
  const byName = all.filter(
    (one) =>
      !byUsername.includes(one) &&
      one.name
        .toLowerCase()
        .split(/\s+/)
        .some((word) => word.startsWith(wanted)),
  );
  return [...byUsername, ...byName].slice(0, MOST_NAMES);
}

/** Said by one person without a pause */
export type Group = { username: string; at: number; messages: Message[] };
const PAUSE = 5 * 60_000;

/** By day, and within a day by who said it */
export function daysOf(messages: Message[]) {
  const days: { day: string; groups: Group[] }[] = [];
  messages.forEach((message) => {
    const day = new Date(message.at).toDateString();
    let last = days[days.length - 1];
    if (last?.day !== day) {
      last = { day, groups: [] };
      days.push(last);
    }
    const group = last.groups[last.groups.length - 1];
    const before = group?.messages[group.messages.length - 1];
    if (
      group?.username === message.username &&
      message.at - before.at < PAUSE
    ) {
      group.messages.push(message);
    } else {
      last.groups.push({
        username: message.username,
        at: message.at,
        messages: [message],
      });
    }
  });
  return days;
}

/** "Today", "Yesterday", "Monday, December 21" */
export function dayName(day: string, now = Date.now()) {
  if (day === new Date(now).toDateString()) return 'Today';
  const before = new Date(now);
  before.setDate(before.getDate() - 1);
  if (day === before.toDateString()) return 'Yesterday';
  return new Date(day).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/** How long to wait before asking again, by how long nothing was said */
export function paceOf(quiet: number, hidden: boolean) {
  if (hidden) return 30_000;
  if (quiet < 60_000) return 2_000;
  return quiet < 5 * 60_000 ? 5_000 : 12_000;
}

export const lengthOf = (words: string) => [...words.trim()].length;

/** What went wrong with a message, in words */
export function problemWith(error: unknown) {
  const text = error instanceof CloudError ? error.message : '';
  if (text.includes('chat:fast')) return 'Slow down a little, then try again.';
  if (text.includes('chat:same')) return 'You just said that.';
  if (text.includes('chat:long')) {
    return `A message can have ${MOST_WORDS} letters.`;
  }
  if (text.includes('chat:muted')) return "You can't write here at the moment.";
  if (text.includes('chat:friends')) return "You aren't friends any more.";
  if (text.includes('chat:private')) return 'Your profile has to be public.';
  return "It couldn't be sent. Try again in a minute.";
}

const rpc = <T>(name: string, args: Record<string, unknown> = {}) =>
  askCloud<T>(`/rest/v1/rpc/${name}`, args);

/* Rooms */

/** Those that were open, by whom they are with; '' is that of everyone */
const rooms = new Map<string, Room>();
// Whoever was blocked is gone from what is there, also while none is open.
blockChanges.subscribe(() => rooms.clear());
/** The one on the screen */
const open = createSignal<string | null>(null);

/** The room of those one watches or reads with (`lib/together.ts`) */
export const TOGETHER = '+';
/** Each has its own. */
export const forgetRoom = () => rooms.delete(TOGETHER);

/** So many of a room are kept while another is open. */
const KEPT = 100;

type Status = 'loading' | 'there' | 'nobody' | 'missing' | 'error';

async function ask(name: string, after = 0, before = 0) {
  const answer = readAnswer(
    await rpc<unknown>('chat', { with_whom: name || null, after, before }),
  );
  if (!answer) return null;
  const [other] = answer.other ? await facesOf([answer.other]) : [];
  return { ...answer, people: await facesOf(answer.people), other };
}

const isLookedAt = () => !document.hidden && document.hasFocus();

/** Keeps a room up to date while it is on the screen */
export function useRoom(name: string) {
  const user = cloudUser.use();
  const id = user && !user.expired ? user.id : '';
  const isOnline = online.use();
  const [room, setRoom] = useState(() => rooms.get(name));
  const [status, setStatus] = useState<Status>(room ? 'there' : 'loading');
  /** On their way, shown already */
  const [sending, setSending] = useState<Message[]>([]);
  const [turn, setTurn] = useState(0);
  const look = useRef<() => Promise<void>>(async () => {});

  const change = useCallback(
    (by: (room: Room | undefined) => Room) => {
      const next = by(rooms.get(name));
      rooms.set(name, next);
      setRoom(next);
      setStatus('there');
    },
    [name],
  );

  useEffect(() => {
    open.set(name);
    return () => {
      open.set(null);
      const left = rooms.get(name);
      if (left && left.messages.length > KEPT) {
        rooms.set(name, {
          ...left,
          messages: left.messages.slice(-KEPT),
          more: true,
        });
      }
    };
  }, [name]);

  useEffect(() => {
    if (!id || !isOnline) return undefined;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running: Promise<void> | undefined;
    let again = false;
    let heardAt = Date.now();

    const lookOnce = async () => {
      const known = rooms.get(name);
      try {
        const answer = await ask(name, known?.rev);
        if (!active) return;
        if (!answer) {
          rooms.delete(name);
          setRoom(undefined);
          setStatus('nobody');
          return;
        }
        if (answer.messages.length) heardAt = Date.now();
        // The list beside it shows the last message too.
        if (
          name &&
          name !== TOGETHER &&
          known &&
          (answer.messages.length || answer.gone.length)
        ) {
          // eslint-disable-next-line no-use-before-define
          lookForChats();
        }
        change((now) => joined(now, answer));
      } catch (error) {
        if (!active) return;
        const missing = problemOf(error) === 'missing';
        if (!missing) console.error(error);
        if (!rooms.get(name)) setStatus(missing ? 'missing' : 'error');
      }
    };
    const run = async () => {
      clearTimeout(timer);
      do {
        again = false;
        // eslint-disable-next-line no-await-in-loop
        await lookOnce();
      } while (again && active);
      running = undefined;
      if (!active) return;
      const quiet = Date.now() - heardAt;
      timer = setTimeout(() => look.current(), paceOf(quiet, document.hidden));
    };
    look.current = () => {
      // What was just sent may not be in an answer that is on its way.
      if (running) again = true;
      else running = run();
      return running ?? Promise.resolve();
    };
    look.current();
    const onFocus = () => {
      heardAt = Date.now();
      look.current();
    };
    window.addEventListener('focus', onFocus);
    const stop = blockChanges.subscribe(() => {
      setRoom(undefined);
      setStatus('loading');
      look.current();
    });
    return () => {
      active = false;
      stop();
      clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
      look.current = async () => {};
    };
  }, [id, isOnline, name, change, turn]);

  const older = useCallback(async () => {
    const first = rooms.get(name)?.messages[0];
    if (!first) return;
    try {
      const answer = await ask(name, 0, first.id);
      // `rev` stays: what is new meanwhile wasn't in it.
      if (answer) change((now) => joined(now, { ...answer, rev: 0 }));
    } catch (error) {
      console.error(error);
    }
  }, [name, change]);

  /** What went wrong, or nothing */
  const send = useCallback(
    async (words: string, username: string, reply?: Reply) => {
      const mine: Message = {
        id: -Date.now(),
        username,
        words: words.trim(),
        at: Date.now(),
        reply,
      };
      setSending((all) => [...all, mine]);
      let wrong = '';
      try {
        await rpc('chat_send', {
          with_whom: name || null,
          words,
          ...(reply && { answers: reply.id }),
        });
        await look.current();
        // eslint-disable-next-line no-use-before-define
        if (name && name !== TOGETHER) talkedAt = Date.now();
      } catch (error) {
        if (!(error instanceof CloudError)) console.error(error);
        wrong = problemWith(error);
        look.current();
      }
      setSending((all) => all.filter((one) => one !== mine));
      return wrong;
    },
    [name],
  );

  const remove = useCallback(
    async (message: Message) => {
      try {
        await rpc('chat_remove', { message: message.id });
        change((now) => ({
          ...now!,
          messages: now!.messages.filter(({ id: one }) => one !== message.id),
        }));
      } catch (error) {
        console.error(error);
        say("It couldn't be deleted. Try again in a minute.");
      }
    },
    [change],
  );

  const retry = useCallback(() => {
    setStatus('loading');
    setTurn((n) => n + 1);
  }, []);

  return { room, status, sending, older, send, remove, retry };
}

/* With whom one wrote */

export type Chat = Speaker & {
  /** The newest message */
  last: number;
  words: string;
  mine: boolean;
  at: number;
  friend: boolean;
  unread: number;
};

/** Someone who named one in the room of everyone, or answered one there */
export type Mention = Speaker & {
  last: number;
  words: string;
  at: number;
  /** Answered, without naming one */
  answered: boolean;
};

export type Chats = {
  user: string;
  /** Those since one last looked, the newest first */
  mentions: Mention[];
  /** Up to which message one did */
  seen: number;
  mod: boolean;
  /** For moderators: how many messages were reported */
  reports: number;
  chats: Chat[];
};

/** `null` while it isn't known */
export const chats = createSignal<Chats | null>(null);

export function readChats(value: unknown) {
  const all = partsOf(value);
  return {
    mod: all.mod === true,
    reports: numberOf(all.reports),
    seen: numberOf(all.seen),
    mentions: listOf(all.mentions).flatMap((row) => {
      const [speaker] = speakersOf([row]);
      if (!speaker) return [];
      const { last, words, at, answered } = partsOf(row);
      return {
        ...speaker,
        last: numberOf(last),
        words: textOf(words, MOST_SENT),
        at: numberOf(at),
        answered: answered === true,
      };
    }),
    chats: listOf(all.chats).flatMap((row) => {
      const [speaker] = speakersOf([row]);
      if (!speaker) return [];
      const { last, words, mine, at, friend, unread } = partsOf(row);
      return {
        ...speaker,
        last: numberOf(last),
        words: textOf(words, MOST_SENT),
        mine: mine === true,
        at: numberOf(at),
        friend: friend === true,
        unread: numberOf(unread),
      };
    }),
  };
}

/** Up to where they were seen on this computer */
let seenHere = 0;

let asking: Promise<void> | undefined;
let askAgain = false;

async function askChats() {
  const user = cloudUser.get();
  if (!hasCloud || !user || user.expired || !online.get()) return;
  try {
    const {
      chats: rows,
      mentions,
      ...rest
    } = readChats(await rpc<unknown>('my_chats'));
    const list = await facesOf(rows);
    const named = await facesOf(mentions);
    if (cloudUser.get()?.id !== user.id) return;
    // Those that were on the screen while this was on its way
    const seen = Math.max(rest.seen, seenHere);
    chats.set({
      ...rest,
      seen,
      user: user.id,
      chats: list,
      mentions: named.filter(({ last }) => last > seen),
    });
  } catch (error) {
    // The database may not know of it yet.
    if (problemOf(error) !== 'missing') console.error(error);
  }
}

export function lookForChats(): Promise<void> {
  if (asking) {
    askAgain = true;
    return asking;
  }
  asking = askChats().finally(() => {
    asking = undefined;
    if (!askAgain) return;
    askAgain = false;
    lookForChats();
  });
  return asking;
}

/** Once it was on the screen */
export async function markRead(name: string, upTo: number) {
  const now = chats.get();
  dropNotices(({ id }) => id === `message:${name}`);
  if (now?.chats.some((one) => one.username === name && one.unread)) {
    chats.set({
      ...now,
      chats: now.chats.map((one) =>
        one.username === name ? { ...one, unread: 0 } : one,
      ),
    });
  }
  try {
    await rpc('chat_read', { with_whom: name, up_to: upTo });
  } catch (error) {
    console.error(error);
  }
}

/** Once the room of everyone was on the screen, up to its last message */
export async function seeMentions({ messages }: Room) {
  const now = chats.get();
  const last = messages[messages.length - 1]?.id ?? 0;
  const before = Math.max(now?.seen ?? 0, seenHere);
  dropNotices(({ kind }) => kind === 'mention');
  if (
    last <= before ||
    !(
      now?.mentions.length ||
      messages.some(({ id, forMe }) => forMe && id > before)
    )
  ) {
    return;
  }
  seenHere = last;
  if (now) chats.set({ ...now, seen: last, mentions: [] });
  try {
    await rpc('mentions_read', { up_to: last });
  } catch (error) {
    console.error(error);
  }
}

/** What wasn't read or seen, and for moderators what was reported */
export function useUnread() {
  const now = chats.use();
  return (now?.chats ?? []).reduce(
    (sum, { unread }) => sum + unread,
    (now?.reports ?? 0) + (now?.mentions.length ?? 0),
  );
}

/** Whoever just wrote wants to know of the answer sooner. */
let talkedAt = 0;
const TALKS = 10 * 60_000;
const TALK_EVERY = 10_000;

/** What the notifications should say of now, compared with the last time */
export function newsOf(before: Map<string, number>, all: Chat[]) {
  return all.filter(
    ({ username, last, unread, mine }) =>
      unread > 0 && !mine && (before.get(username) ?? 0) < last,
  );
}

/** What a notification says of the newest message */
export const saidIn = ({ words, unread }: Pick<Chat, 'words' | 'unread'>) => ({
  note: unread > 1 ? `${unread} messages` : 'Message',
  // The database sends the beginning of a long one.
  text: words.length < MOST_SENT ? words : `${words.trimEnd()}...`,
});

/** Those that were read, also on another computer, or changed since */
function keepUp({ chats: all, mentions }: Chats) {
  dropNotices(
    ({ id, kind }) =>
      kind === 'mention' &&
      !mentions.some(({ username }) => id === `mention:${username}`),
  );
  const byKey = new Map(all.map((one) => [`message:${one.username}`, one]));
  dropNotices(({ id, kind }) => kind === 'message' && !byKey.get(id)?.unread);
  const isOld = ({ id, note, text }: Notice) => {
    const now = byKey.get(id);
    return !!now && (saidIn(now).text !== text || saidIn(now).note !== note);
  };
  if (!notices.get().some(isOld)) return;
  notices.update((kept) =>
    kept.map((one) =>
      isOld(one) ? { ...one, ...saidIn(byKey.get(one.id)!) } : one,
    ),
  );
}

/** Mounted once: says when somebody wrote */
export function useChats() {
  const user = cloudUser.use();
  const id = user && !user.expired ? user.id : '';
  const mark = chatMark.use();
  const now = chats.use();
  const opened = open.use();
  const told = useRef(new Map<string, number>());
  const reports = useRef(0);

  useEffect(() => {
    chats.set(null);
    rooms.clear();
    told.current.clear();
    reports.current = 0;
    talkedAt = 0;
    seenHere = 0;
  }, [id]);
  useEffect(() => {
    if (mark) lookForChats();
    // Also what was written in the room that was just left
  }, [mark, id, opened]);
  useEffect(() => {
    if (!id) return undefined;
    const timer = setInterval(() => {
      if (Date.now() - talkedAt < TALKS && !document.hidden) lookForChats();
    }, TALK_EVERY);
    return () => clearInterval(timer);
  }, [id]);

  useEffect(() => {
    if (!id || now?.user !== id) return;
    newsOf(told.current, now.chats).forEach(
      ({ username, name, unread, words, last, at }) => {
        told.current.set(username, last);
        const key = `message:${username}`;
        const isHere = open.get() === username && isLookedAt();
        // It was said before a restart.
        const known = notices
          .get()
          .some((one) => one.id === key && one.at > at);
        if (isHere || known || !prefs.get().notifyMessages) return;
        notify({
          id: key,
          kind: 'message',
          title: name,
          ...saidIn({ words, unread }),
          path: `/chat/${username}`,
          username,
          user: id,
        });
      },
    );
    // The oldest first, so that the newest of each person is what stays
    [...now.mentions].reverse().forEach((one) => {
      const { username, name, picture, words, last, at } = one;
      const key = `mention:${username}`;
      if ((told.current.get(key) ?? 0) >= last) return;
      told.current.set(key, last);
      const isHere = open.get() === '' && isLookedAt();
      const known = notices.get().some(({ id: of, at: t }) => {
        return of === key && t > at;
      });
      if (isHere || known || !prefs.get().notifyMentions) return;
      notify({
        id: key,
        kind: 'mention',
        title: name,
        note: one.answered ? 'Replied to you' : 'Mentioned you',
        text: saidIn({ words, unread: 1 }).text,
        path: `/chat?at=${last}`,
        username,
        // Their own pictures are long.
        coverURL: picture?.startsWith('https:') ? picture : undefined,
        user: id,
      });
    });
    keepUp(now);
    if (now.reports > reports.current) {
      notify({
        id: 'reports',
        kind: 'report',
        title: 'Reported messages',
        text:
          now.reports === 1 ? 'One to look at' : `${now.reports} to look at`,
        path: '/chat/-/reports',
        user: id,
      });
    }
    if (!now.reports) dropNotices(({ id: one }) => one === 'reports');
    reports.current = now.reports;
  }, [now, id]);
}

/* Reports and moderators */

export const MESSAGE_REASONS = {
  insults: 'Insults, hate or threats',
  spam: 'Spam or advertising',
  adult: 'Sexual or violent',
  spoilers: 'Spoilers',
  other: 'Something else',
};
export type MessageReason = keyof typeof MESSAGE_REASONS;

export const reportMessage = (message: number, reason: MessageReason) =>
  rpc('chat_report', { message, reason });

export type Reported = Speaker & {
  id: number;
  words: string;
  /** Said to everyone, not to a friend */
  everyone: boolean;
  reasons: string[];
  count: number;
  at: number;
  muted: boolean;
};

export async function getReports(): Promise<Reported[]> {
  const rows = listOf(await rpc<unknown>('chat_reports'));
  const all = rows.flatMap((row) => {
    const [speaker] = speakersOf([row]);
    if (!speaker) return [];
    const { id, words, everyone, reasons, count, at, muted } = partsOf(row);
    return {
      ...speaker,
      id: numberOf(id),
      words: textOf(words, 2 * MOST_WORDS),
      everyone: everyone === true,
      reasons: listOf(reasons).flatMap(
        (one) => MESSAGE_REASONS[one as MessageReason] ?? [],
      ),
      count: numberOf(count),
      at: numberOf(at),
      muted: muted === true,
    };
  });
  return facesOf(all);
}

/** It is fine; one that was hidden is back. */
export const settle = (message: number) => rpc('chat_settle', { message });
export const removeMessage = (message: number) =>
  rpc('chat_remove', { message });

/** For so many hours; `null` is for good, 0 no longer */
export async function mute(username: string, hours: number | null) {
  try {
    await rpc('chat_mute', { wanted: username, hours });
    return true;
  } catch (error) {
    console.error(error);
    say("That didn't work. Try again in a minute.");
    return false;
  }
}

export const MUTES: { label: string; hours: number | null }[] = [
  { label: 'For an hour', hours: 1 },
  { label: 'For a day', hours: 24 },
  { label: 'For a week', hours: 7 * 24 },
  { label: 'For good', hours: null },
];
