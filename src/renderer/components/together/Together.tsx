import { useEffect, useRef, useState } from 'react';
import Conversation from '../chat/Conversation';
import Avatar from '../profile/Avatar';
import { BarButton, Note } from '../ui/Bar';
import Switch from '../ui/Switch';
import { CloseIcon } from '../ui/icons';
import { TOGETHER } from '../../lib/chat';
import { Known, circle, isFriend } from '../../lib/circle';
import { hasCloud } from '../../lib/cloud';
import { online } from '../../lib/online';
import { around } from '../../lib/presence';
import { cloudUser, publicPage } from '../../lib/store';
import {
  Doing,
  Entry,
  Kind,
  Member,
  change,
  happened,
  invite,
  isForAll,
  leave,
  panelOpen,
  party,
  start,
  waitedFor,
} from '../../lib/together';
import { percent } from '../../lib/text';

/** What is open here, to begin with */
export type Here = {
  entry: Entry;
  place?: number;
  speed?: number;
  playing?: boolean;
};

const WORDS: Record<Kind, { title: string; ask: string }> = {
  watching: {
    title: 'Watch together',
    ask: 'It plays at the same moment for everyone. Whoever pauses or jumps does so for all.',
  },
  reading: {
    title: 'Read together',
    ask: 'You see where the others are, and can talk while you read.',
  },
};

const FACE = 'shrink-0 !rounded-lg !bg-line [&_bdi]:text-sm';
const SMALL = 'btn h-9 min-w-20 px-3 text-sm';

/** In the bars of the player and the readers */
export function TogetherButton() {
  const open = panelOpen.use();
  const now = party.use();
  if (!hasCloud) return null;
  return (
    <BarButton
      tour="bar-together"
      label="Together"
      hint={
        now ? 'Who is here, and the chat' : 'With friends, at the same time'
      }
      onClick={() => panelOpen.set(!open)}
    >
      Together
    </BarButton>
  );
}

const placeOf = ({ page, total }: Doing, isText: boolean) =>
  isText ? percent(page, total) : `${page} / ${total}`;

function Person({
  member,
  isMe,
  isText,
  onGo,
}: {
  member: Member;
  isMe: boolean;
  isText: boolean;
  /** To where they read */
  onGo?: (doing: Doing) => void;
}) {
  const { name, picture, here, away, waited, doing } = member;
  let state = 'Here';
  if (!here) state = 'Not here';
  else if (away) state = 'Away';
  else if (waited) state = 'Loading';
  else if (doing) state = `${doing.label}, ${placeOf(doing, isText)}`;
  return (
    <li
      className={`flex items-center gap-3 py-1.5 ${here ? '' : 'opacity-60'}`}
    >
      <Avatar src={picture} name={name} className={`h-9 w-9 ${FACE}`} />
      <span className="min-w-0 flex-1 leading-5">
        <bdi className="block truncate text-[15px] font-medium">
          {isMe ? 'You' : name}
        </bdi>
        <bdi className="block truncate text-[13px] tabular-nums text-muted">
          {state}
        </bdi>
      </span>
      {onGo && doing && here && !isMe && (
        <button
          type="button"
          title="Go to where they are"
          onClick={() => onGo(doing)}
          className={`${SMALL} btn-quiet`}
        >
          Go there
        </button>
      )}
    </li>
  );
}

/** Those one can ask, who have the app open first */
function Friends({
  friends,
  kind,
  here,
}: {
  friends: Known[];
  kind: Kind;
  here: Here;
}) {
  const now = party.use();
  const seen = around.use();
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [asked, setAsked] = useState<string[]>([]);

  const ask = async ({ username }: Known) => {
    setBusy(username);
    setProblem('');
    let wrong = '';
    try {
      if (!(await isForAll(here.entry))) {
        wrong = "Titles for adults can't be shared.";
      }
    } catch {
      wrong = "That didn't work. Try again in a minute.";
    }
    if (!wrong && !party.get()) wrong = await start(kind, here.entry, here);
    if (!wrong) wrong = await invite(username);
    setBusy('');
    setProblem(wrong);
    if (!wrong) setAsked((all) => [...all, username]);
  };

  const isHere = (username: string) =>
    now?.people.some((one) => one.here && one.username === username);
  const list = friends
    .filter(({ username }) => !isHere(username))
    .sort(
      (a, b) => Number(seen.has(b.username)) - Number(seen.has(a.username)),
    );
  return (
    <>
      <ul className="-mx-1 max-h-60 overflow-y-auto overscroll-contain px-1">
        {list.map((friend) => {
          const { username, name, picture } = friend;
          const isAsked = asked.includes(username);
          return (
            <li key={username} className="flex items-center gap-3 py-1.5">
              <Avatar src={picture} name={name} className={`h-9 w-9 ${FACE}`} />
              <span className="min-w-0 flex-1 leading-5">
                <bdi className="block truncate text-[15px] font-medium">
                  {name}
                </bdi>
                <span className="block truncate text-[13px] text-muted">
                  {seen.has(username) ? 'Online' : `@${username}`}
                </span>
              </span>
              <button
                type="button"
                disabled={!!busy || isAsked}
                onClick={() => ask(friend)}
                className={`${SMALL} ${isAsked || busy === username ? 'bg-ink/10' : 'btn-primary'}`}
              >
                {isAsked ? 'Invited' : 'Invite'}
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className="mt-1 text-sm leading-6 empty:hidden">
        {problem}
      </p>
    </>
  );
}

function Panel({
  kind,
  here,
  isText,
  page,
  onGo,
}: {
  kind: Kind;
  here: Here;
  isText: boolean;
  /** Where one reads */
  page?: number;
  onGo?: (doing: Doing) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const now = party.use();
  const user = cloudUser.use();
  const mine = publicPage.use();
  const friends = (circle.use()?.people ?? []).filter(isFriend);
  const [asking, setAsking] = useState(false);
  const me = mine?.username ?? '';
  const others = (now?.people ?? []).filter(({ username }) => username !== me);
  const isAlone = !others.some((one) => one.here);

  useEffect(() => ref.current?.focus(), []);
  // Whoever was asked came.
  useEffect(() => setAsking(false), [isAlone]);

  let missing = '';
  if (!user || user.expired) {
    missing = 'Log in to Reimi first. It is in the settings of the app.';
  } else if (!mine?.listed) {
    missing =
      'Your friends have to be able to find you, so make your profile public first.';
  } else if (!friends.length && !now) {
    missing =
      'This is for friends: people you follow who follow you back. Look for them under People.';
  }

  return (
    <div
      ref={ref}
      data-together
      role="dialog"
      aria-label={WORDS[kind].title}
      tabIndex={-1}
      onKeyDown={(e) => {
        // On the panel itself, the player and the readers see to it.
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        if (e.target === e.currentTarget) return;
        e.preventDefault();
        panelOpen.set(false);
      }}
      onWheel={(e) => e.stopPropagation()}
      onMouseMove={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.stopPropagation();
        e.preventDefault();
      }}
      // It ends over the bar at the bottom, and is only as long as it has to be
      // while there is nobody to talk to.
      className={`pop absolute right-4 top-4 z-40 flex max-h-[calc(100%-112px)] w-[368px] max-w-[calc(100%-32px)] flex-col outline-none ${now && !isAlone ? 'h-[calc(100%-112px)]' : ''}`}
      style={{ transformOrigin: '100% 100%' }}
    >
      {/* Apart, or the menus in it would be placed by it */}
      <div aria-hidden className="float absolute inset-0 -z-10 rounded-2xl" />
      <header className="flex shrink-0 items-center gap-2 py-2 pe-2 ps-4">
        <h2 className="flex-1 font-semibold">{WORDS[kind].title}</h2>
        <button
          type="button"
          aria-label="Close"
          title="Close (Esc)"
          onClick={() => panelOpen.set(false)}
          className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-ink/15"
        >
          <CloseIcon aria-hidden className="h-4 w-4" />
        </button>
      </header>
      {missing ? (
        <p className="px-4 pb-4 text-[15px] leading-6 text-muted">{missing}</p>
      ) : (
        <div className="shrink-0 px-4 pb-3">
          {now ? (
            <ul aria-label="People">
              {now.people
                .filter((one) => one.here || one.username !== me)
                .map((one) => (
                  <Person
                    key={one.username}
                    member={one}
                    isMe={one.username === me}
                    isText={isText}
                    onGo={now.same ? undefined : onGo}
                  />
                ))}
            </ul>
          ) : (
            <p className="mb-2 text-[15px] leading-6 text-muted">
              {WORDS[kind].ask}
            </p>
          )}
          {(!now || asking) && (
            <section aria-label="Friends" className={now ? 'mt-2' : ''}>
              <Friends friends={friends} kind={kind} here={here} />
            </section>
          )}
          {now && kind === 'reading' && (
            <div className="mt-2 flex items-center gap-4 py-1.5">
              <span className="min-w-0 flex-1 leading-5">
                <span className="block text-[15px]">Turn pages together</span>
                <span className="block text-[13px] text-muted">
                  Whoever turns one does so for everyone
                </span>
              </span>
              <Switch
                label="Turn pages together"
                on={now.same}
                onChange={(same) =>
                  change({
                    same,
                    ...(same && {
                      place: page,
                      ...(here.entry.path !== now.entry.path && {
                        entry: here.entry,
                      }),
                    }),
                  })
                }
              />
            </div>
          )}
          {now && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                aria-expanded={asking}
                onClick={() => setAsking(!asking)}
                className={`${SMALL} btn-quiet flex-1`}
              >
                Invite a friend
              </button>
              <button
                type="button"
                onClick={leave}
                className={`${SMALL} btn-quiet flex-1`}
              >
                Leave
              </button>
            </div>
          )}
        </div>
      )}
      {now && !isAlone && (
        <div className="flex min-h-0 flex-1 flex-col border-t border-ink/10 [--side:16px]">
          <Conversation name={TOGETHER} />
        </div>
      )}
    </div>
  );
}

/** What was just done or said stays for so long. */
const SAID_FOR = 7000;
const TOLD_FOR = 3500;
/** Loading takes a moment every time; only then is it said. */
const LATE = 700;

/** Who is there, in the corner, and what they do and say */
function Sign({ kind, quiet }: { kind: Kind; quiet: boolean }) {
  const now = party.use()!;
  const open = panelOpen.use();
  const news = happened.use();
  const me = publicPage.use()?.username ?? '';
  const [told, setTold] = useState('');
  const [said, setSaid] = useState<typeof now.said>();
  const [late, setLate] = useState(false);
  /** Up to which one was seen */
  const seen = useRef(now.said?.id ?? 0);

  const newsId = news?.id;
  const firstNews = useRef(newsId);
  useEffect(() => {
    const text = happened.get()?.text;
    if (!text || newsId === firstNews.current) return undefined;
    setTold(text);
    const timer = setTimeout(() => setTold(''), TOLD_FOR);
    return () => clearTimeout(timer);
  }, [newsId]);

  const last = now.said?.id ?? 0;
  useEffect(() => {
    if (open) {
      seen.current = last;
      setSaid(undefined);
      return undefined;
    }
    if (last <= seen.current) return undefined;
    setSaid(party.get()?.said);
    const timer = setTimeout(() => setSaid(undefined), SAID_FOR);
    return () => clearTimeout(timer);
  }, [last, open]);
  const isNew = !open && last > seen.current;

  const waiting = waitedFor(now).filter(({ username }) => username !== me);
  const isWaiting = waiting.length > 0;
  useEffect(() => {
    setLate(false);
    if (!isWaiting) return undefined;
    const timer = setTimeout(() => setLate(true), LATE);
    return () => clearTimeout(timer);
  }, [isWaiting]);

  const others = now.people.filter(
    ({ here, username }) => here && username !== me,
  );
  if (open) return null;
  return (
    <>
      <div
        data-together
        className="pointer-events-none absolute right-4 top-4 z-30 flex max-w-[min(360px,60%)] flex-col items-end gap-2"
      >
        <button
          type="button"
          aria-label={WORDS[kind].title}
          title="Who is here, and the chat"
          onClick={() => panelOpen.set(true)}
          className={`pointer-events-auto flex h-10 max-w-full items-center gap-2 rounded-full bg-black/70 p-1 text-sm transition-opacity duration-200 hover:opacity-100 focus-visible:opacity-100 ${quiet && !told && !said && !isNew ? 'opacity-50' : ''}`}
        >
          {told && (
            <bdi role="status" className="min-w-0 truncate ps-3">
              {told}
            </bdi>
          )}
          {isNew && !said && <span className="ps-3">New message</span>}
          {!others.length && !told && <span className="px-3">Invited</span>}
          <span className="flex shrink-0 -space-x-2">
            {others.slice(0, 5).map(({ username, name, picture }) => (
              <Avatar
                key={username}
                src={picture}
                name={name}
                className="h-8 w-8 !rounded-full !bg-line ring-2 ring-black [&_bdi]:text-sm"
              />
            ))}
          </span>
        </button>
        {said && (
          <button
            key={said.id}
            type="button"
            onClick={() => panelOpen.set(true)}
            className="rise-in pointer-events-auto max-w-full rounded-2xl bg-black/80 px-4 py-2.5 text-start text-[15px] leading-6"
          >
            <bdi className="block text-[13px] font-medium leading-5 text-muted">
              {said.name}
            </bdi>
            <bdi className="line-clamp-3 [overflow-wrap:anywhere]">
              {said.words}
            </bdi>
          </button>
        )}
      </div>
      {late && (
        <Note
          text="One moment"
          detail={`Waiting for ${waiting.map(({ name }) => name).join(', ')}`}
        />
      )}
    </>
  );
}

/** Over the player and the readers. In the corner there is no room for it. */
export default function Together({
  kind,
  here,
  isText = false,
  quiet = false,
  page = undefined,
  onGo = undefined,
}: {
  kind: Kind;
  here: Here | null;
  isText?: boolean;
  /** Fainter while nothing else shows */
  quiet?: boolean;
  page?: number;
  onGo?: (doing: Doing) => void;
}) {
  const open = panelOpen.use();
  const now = party.use();
  const isOnline = online.use();
  if (now && now.kind !== kind) return null;
  return (
    <>
      {now && <Sign key={now.id} kind={kind} quiet={quiet} />}
      {open && here && isOnline && (
        <Panel
          kind={kind}
          here={here}
          isText={isText}
          page={page}
          onGo={onGo}
        />
      )}
    </>
  );
}
