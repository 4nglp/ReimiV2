import { MouseEvent, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../profile/Avatar';
import { MoreIcon } from '../ui/icons';
import { Group, Message, Room, dayName, daysOf } from '../../lib/chat';

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

type OnMenu = (e: MouseEvent, message: Message) => void;

function Words({
  message,
  side,
  onMenu,
}: {
  message: Message;
  /** In a private one, whose it is; everyone's have no bubbles */
  side?: 'mine' | 'theirs';
  onMenu: OnMenu;
}) {
  const isSent = message.id > 0;
  let look = '';
  if (side) look = 'w-fit max-w-[min(75%,560px)] rounded-2xl px-3.5 py-2';
  if (side === 'mine') look += ' bg-ink text-paper';
  if (side === 'theirs') look += ' bg-surface';
  return (
    <li
      onContextMenu={(e) => isSent && onMenu(e, message)}
      className={`group/message flex items-center gap-1 ${side === 'mine' ? 'flex-row-reverse' : ''} ${isSent ? '' : 'opacity-50'}`}
    >
      <p
        dir="auto"
        title={timeOf(message.at)}
        // Letters piled on each other stay within their own message.
        className={`min-w-0 select-text overflow-clip whitespace-pre-wrap text-[15px] leading-6 [overflow-wrap:anywhere] ${look}`}
      >
        {message.words}
      </p>
      {isSent && (
        <button
          type="button"
          data-menu
          aria-label="More about this message"
          aria-haspopup="menu"
          onClick={(e) => onMenu(e, message)}
          className="flex h-6 w-8 shrink-0 items-center justify-center rounded-md text-muted opacity-0 transition-[opacity,color,background-color] duration-150 hover:bg-ink/10 hover:text-ink focus-visible:opacity-100 group-hover/message:opacity-100"
        >
          <MoreIcon aria-hidden className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}

function Said({
  group,
  room,
  me,
  onMenu,
}: {
  group: Group;
  room: Room;
  me: string;
  onMenu: OnMenu;
}) {
  const { username, at, messages } = group;
  if (room.other) {
    const side = username === me ? 'mine' : 'theirs';
    return (
      <li className="mt-4">
        <ul className="flex flex-col gap-1">
          {messages.map((message) => (
            <Words
              key={message.id}
              message={message}
              side={side}
              onMenu={onMenu}
            />
          ))}
        </ul>
        <p
          className={`mt-1 px-1 text-xs text-muted ${side === 'mine' ? 'text-end' : ''}`}
        >
          {timeOf(messages[messages.length - 1].at)}
        </p>
      </li>
    );
  }
  const {
    name = username,
    picture,
    title,
    ownTitle,
    mod,
  } = room.people[username] ?? {};
  const page = username === me ? '/profile' : `/people/${username}`;
  return (
    <li className="mt-5 flex gap-3">
      <Link to={page} tabIndex={-1} aria-hidden className="h-fit shrink-0">
        <Avatar
          src={picture}
          name={name}
          className="h-10 w-10 !rounded-lg !bg-surface [&_bdi]:text-base"
        />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2 leading-5">
          <Link
            to={page}
            className="min-w-0 truncate font-semibold underline-offset-4 hover:underline"
          >
            <bdi>{name}</bdi>
          </Link>
          {mod && (
            <span className="shrink-0 rounded-md bg-ink px-1.5 text-[11px] font-semibold leading-[18px] text-paper">
              Moderator
            </span>
          )}
          {title && (
            <span
              className={`shrink-0 rounded-md px-1.5 text-[11px] font-medium leading-[18px] ${ownTitle ? 'ring-1 ring-inset ring-ink/40' : 'bg-ink/10'}`}
            >
              <bdi>{title}</bdi>
            </span>
          )}
          <span className="shrink-0 text-xs text-muted">{timeOf(at)}</span>
        </p>
        <ul className="mt-0.5">
          {messages.map((message) => (
            <Words key={message.id} message={message} onMenu={onMenu} />
          ))}
        </ul>
      </div>
    </li>
  );
}

/** Near enough to the end to go along with what is new */
const NEAR = 80;

/** Stays at the end while one is there, and where one is otherwise */
export default function Messages({
  room,
  sending,
  me,
  empty,
  onMenu,
  onOlder,
}: {
  room: Room;
  sending: Message[];
  me: string;
  empty: string;
  onMenu: OnMenu;
  onOlder: () => Promise<void>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  /** What was there before, to stay in place when older ones come over it */
  const before = useRef({ first: 0, last: 0, height: 0 });
  const [isNew, setIsNew] = useState(false);
  const [loading, setLoading] = useState(false);

  const all = [...room.messages, ...sending];
  const first = room.messages[0]?.id ?? 0;
  const last = room.messages[room.messages.length - 1];

  const toEnd = () => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
    setIsNew(false);
  };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const was = before.current;
    if (was.first && first < was.first) {
      el.scrollTop += el.scrollHeight - was.height;
    } else if (atEnd.current || sending.length) {
      toEnd();
    } else if (last && last.id > was.last) {
      setIsNew(true);
    }
    before.current = {
      first,
      last: last?.id ?? 0,
      height: el.scrollHeight,
    };
  }, [first, last, sending.length]);

  // The field under it grows, and the window changes.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => {
      if (atEnd.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const loadOlder = async () => {
    if (loading || !room.more) return;
    setLoading(true);
    await onOlder();
    setLoading(false);
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={box}
        role="log"
        aria-label="Messages"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          atEnd.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < NEAR;
          if (atEnd.current) setIsNew(false);
          if (el.scrollTop < 200) loadOlder();
        }}
        className="flex h-full flex-col overflow-y-auto overscroll-contain px-8 -outline-offset-2 [overflow-anchor:none]"
      >
        {/* Few of them are at the bottom. */}
        <div className="mt-auto pb-4">
          {room.more && (
            <p className="py-4 text-center text-sm">
              <button
                type="button"
                onClick={loadOlder}
                className="font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
              >
                {loading ? 'Loading older messages' : 'Older messages'}
              </button>
            </p>
          )}
          {all.length ? (
            daysOf(all).map(({ day, groups }) => (
              <section key={day} aria-label={dayName(day)}>
                <h2 className="mt-6 text-center text-xs font-medium text-muted">
                  {dayName(day)}
                </h2>
                <ul>
                  {groups.map((group) => (
                    <Said
                      key={group.messages[0].id}
                      group={group}
                      room={room}
                      me={me}
                      onMenu={onMenu}
                    />
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <p className="py-8 text-muted">{empty}</p>
          )}
        </div>
      </div>
      {isNew && (
        <button
          type="button"
          onClick={toEnd}
          className="float absolute inset-x-0 bottom-3 mx-auto h-10 w-fit rounded-full px-4 text-sm font-medium transition-colors duration-150 hover:bg-ink hover:text-paper"
        >
          New messages
        </button>
      )}
    </div>
  );
}
