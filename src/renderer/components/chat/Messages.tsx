import {
  MouseEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../profile/Avatar';
import { say } from '../ui/Toast';
import { MoreIcon, ReplyIcon } from '../ui/icons';
import {
  Group,
  Message,
  Reply,
  Room,
  dayName,
  daysOf,
  namedIn,
} from '../../lib/chat';
import { touring } from '../../lib/guide';

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

/** What a message answers, over it */
function Answered({
  reply,
  isMine,
  onFind,
}: {
  reply: Reply;
  /** In a private one, over what is on the right */
  isMine: boolean;
  onFind: (id: number) => void;
}) {
  const { id, username, name, words } = reply;
  const look = `flex max-w-full gap-1.5 pt-1 text-[13px] leading-5 text-muted ${isMine ? 'ms-auto px-1' : ''}`;
  if (!username) {
    return <p className={look}>Reply to a message that is gone</p>;
  }
  return (
    <button
      type="button"
      title="Go to that message"
      onClick={() => onFind(id)}
      className={`${look} transition-colors duration-150 hover:text-ink`}
    >
      <span className="shrink-0">
        Reply to <bdi className="font-medium text-ink/85">{name}</bdi>
      </span>
      <bdi className="min-w-0 truncate">{words}</bdi>
    </button>
  );
}

/** What each message can do; the same for all of them */
type Actions = {
  onMenu: (e: MouseEvent, message: Message) => void;
  onFind: (id: number) => void;
  /** Where one can answer; pressed again it is taken back */
  onReply?: (message: Message) => void;
  /** The one that is being answered */
  answering?: number;
  /** The one the guide points at, and whether it does so now */
  example?: number;
  guided: boolean;
  /** Without links, where they would lead away from a video or a chapter */
  isStill: boolean;
};

const BUTTON =
  'flex h-6 w-8 shrink-0 items-center justify-center rounded-md transition-[opacity,color,background-color] duration-150 hover:bg-ink hover:text-paper focus-visible:opacity-100 group-hover/message:opacity-100';

function Words({
  message,
  side,
  actions,
}: {
  message: Message;
  /** In a private one, whose it is; everyone's have no bubbles */
  side?: 'mine' | 'theirs';
  actions: Actions;
}) {
  const { onMenu, onFind, onReply, answering, example, guided, isStill } =
    actions;
  const isSent = message.id > 0;
  const isAnswered = message.id === answering;
  const isExample = message.id === example;
  const hidden = isExample && guided ? '' : 'opacity-0';
  let look = '';
  if (side) look = 'w-fit max-w-[min(75%,560px)] rounded-2xl px-3.5 py-2';
  if (side === 'mine') look += ' bg-ink text-paper';
  if (side === 'theirs') look += ' bg-surface';
  if (side && isAnswered) look += ' ring-2 ring-ink/50';
  const line = (
    <div
      className={`flex items-center gap-1 ${side === 'mine' ? 'flex-row-reverse' : ''}`}
    >
      <p
        dir="auto"
        title={timeOf(message.at)}
        // Letters piled on each other stay within their own message.
        className={`min-w-0 select-text overflow-clip whitespace-pre-wrap text-[15px] leading-6 [overflow-wrap:anywhere] ${look}`}
      >
        {namedIn(message).map(({ text, username }, i) =>
          username && !isStill ? (
            <Link
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              to={`/people/${username}`}
              className="rounded bg-ink/15 px-1 font-medium transition-colors duration-150 hover:bg-ink hover:text-paper"
            >
              {text}
            </Link>
          ) : (
            text
          ),
        )}
      </p>
      {isSent && onReply && (
        <button
          type="button"
          data-reply
          aria-label={isAnswered ? "Don't reply" : 'Reply'}
          title={isAnswered ? "Don't reply (Esc)" : 'Reply'}
          aria-pressed={isAnswered}
          onClick={() => onReply(message)}
          className={`${BUTTON} ${side === 'mine' ? 'me-1' : 'ms-1'} ${isAnswered ? 'text-ink' : `text-muted ${hidden}`}`}
        >
          <ReplyIcon aria-hidden className="h-[18px] w-[18px]" />
        </button>
      )}
      {isSent && (
        <button
          type="button"
          data-menu
          aria-label="More about this message"
          aria-haspopup="menu"
          onClick={(e) => onMenu(e, message)}
          className={`${BUTTON} text-muted ${hidden}`}
        >
          <MoreIcon aria-hidden className="h-4 w-4" />
        </button>
      )}
    </div>
  );
  // Everyone's go from one side to the other, so it has to be plain which one
  // the buttons are for.
  let row = '';
  if (!side) {
    row = '-mx-2.5 rounded-lg px-2.5';
    if (message.forMe) row += ' my-0.5 py-1';
    if (isAnswered) row += ' bg-ink/15';
    else row += message.forMe ? ' bg-line/70' : ' hover:bg-line/50';
  }
  return (
    <li
      data-message={message.id}
      data-tour={isExample ? 'message' : undefined}
      onContextMenu={(e) => isSent && onMenu(e, message)}
      className={`group/message ${row} ${isSent ? '' : 'opacity-50'}`}
    >
      {message.reply && (
        <Answered
          reply={message.reply}
          isMine={side === 'mine'}
          onFind={onFind}
        />
      )}
      {line}
    </li>
  );
}

function Said({
  group,
  room,
  me,
  actions,
}: {
  group: Group;
  room: Room;
  me: string;
  actions: Actions;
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
              actions={actions}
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
  const face = (
    <Avatar
      src={picture}
      name={name}
      className={`!rounded-lg !bg-surface [&_bdi]:text-base ${actions.isStill ? 'h-8 w-8' : 'h-10 w-10'}`}
    />
  );
  return (
    <li className="mt-5 flex gap-3">
      {actions.isStill ? (
        <div className="h-fit shrink-0">{face}</div>
      ) : (
        <Link to={page} tabIndex={-1} aria-hidden className="h-fit shrink-0">
          {face}
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2 leading-5">
          {actions.isStill ? (
            <bdi className="min-w-0 truncate font-semibold">{name}</bdi>
          ) : (
            <Link
              to={page}
              className="min-w-0 truncate font-semibold underline-offset-4 hover:underline"
            >
              <bdi>{name}</bdi>
            </Link>
          )}
          {mod && !actions.isStill && (
            <span className="shrink-0 rounded-md bg-ink px-1.5 text-[11px] font-semibold leading-[18px] text-paper">
              Moderator
            </span>
          )}
          {title && !actions.isStill && (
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
            <Words key={message.id} message={message} actions={actions} />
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
  isStill,
  target,
  answering,
  onMenu,
  onReply,
  onOlder,
}: {
  room: Room;
  sending: Message[];
  me: string;
  empty: string;
  isStill: boolean;
  /** The message that a notification was about */
  target?: number;
  answering?: number;
  onMenu: Actions['onMenu'];
  onReply?: Actions['onReply'];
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
  const guided = !!touring.use();
  const example =
    onReply &&
    [...room.messages].reverse().find(({ username }) => username !== me)?.id;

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

  /** Brings a message into sight and lights it for a moment */
  const find = (id: number) => {
    const el = box.current?.querySelector(`[data-message="${id}"]`);
    if (!el) {
      say('That message is further up');
      return;
    }
    el.scrollIntoView({ block: 'center' });
    el.classList.remove('found');
    // So that it begins again
    el.getBoundingClientRect();
    el.classList.add('found');
  };
  const isThere = room.messages.some(({ id }) => id === target);
  useEffect(() => {
    if (target && isThere) find(target);
  }, [target, isThere]);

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
        className="flex h-full flex-col overflow-y-auto overscroll-contain px-[var(--side,32px)] -outline-offset-2 [overflow-anchor:none]"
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
                      actions={{
                        onMenu,
                        onFind: find,
                        onReply,
                        answering,
                        example,
                        guided,
                        isStill,
                      }}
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
