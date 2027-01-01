import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Composer from './Composer';
import Messages from './Messages';
import ReportMessage from './ReportMessage';
import Avatar from '../profile/Avatar';
import PublicProfile from '../profile/PublicProfile';
import Status from '../profile/Status';
import Menu, { MenuItem } from '../ui/Menu';
import { Message as Notice } from '../ui/States';
import { say } from '../ui/Toast';
import {
  MUTES,
  Message,
  Room,
  TOGETHER,
  chats,
  markRead,
  mute,
  seeMentions,
  useRoom,
} from '../../lib/chat';
import { circle } from '../../lib/circle';
import useDiscord from '../../lib/discord';
import { chatPresence } from '../../lib/me';
import { publicPage } from '../../lib/store';

const FOR_GOOD = 365 * 24 * 60 * 60_000;

/** Why one can't write there, in the place of the field */
function Refused({ room }: { room: Room }) {
  const [editing, setEditing] = useState(false);
  let text: ReactNode;
  if (room.refusal === 'private') {
    text = 'Everyone sees who writes here, so your profile has to be public.';
  } else if (room.refusal === 'friends') {
    text = 'You can write to each other while you both follow each other.';
  } else {
    const until = room.until ?? 0;
    text =
      until - Date.now() > FOR_GOOD
        ? "A moderator muted you, so you can't write here."
        : `A moderator muted you until ${new Date(until).toLocaleString('en-US', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`;
  }
  return (
    <div className="mb-7 flex min-h-14 items-center justify-between gap-4 rounded-xl bg-surface px-4 py-2 text-[15px] text-muted">
      <p>{text}</p>
      {room.refusal === 'private' && (
        <>
          <button
            type="button"
            className="btn btn-primary h-10"
            onClick={() => setEditing(true)}
          >
            Make it public
          </button>
          <PublicProfile open={editing} onClose={() => setEditing(false)} />
        </>
      )}
    </div>
  );
}

/**
 * One room. `name` is who it is with; that of everyone has none. That of those
 * one watches or reads with is in a panel, where no link may lead elsewhere.
 */
export default function Conversation({ name }: { name: string }) {
  const { room, status, sending, older, send, remove, retry } = useRoom(name);
  const navigate = useNavigate();
  const { search } = useLocation();
  const isPanel = name === TOGETHER;
  const target = Number(new URLSearchParams(search).get('at')) || undefined;
  const around = circle.use()?.people ?? [];
  const mentions = chats.use()?.mentions;
  const me = publicPage.use()?.username ?? '';
  const unread = chats
    .use()
    ?.chats.find((one) => one.username === name)?.unread;
  const [menu, setMenu] = useState<{
    at: { x: number; y: number };
    message: Message;
  } | null>(null);
  const [answering, setAnswering] = useState<Message | null>(null);
  const [reporting, setReporting] = useState<Message | null>(null);
  useDiscord(room?.other && !room.refusal ? chatPresence(room.other) : null);
  const close = useCallback(() => setMenu(null), []);

  // Read once it is on the screen of someone who is there
  const theirs = room?.messages.filter(({ username }) => username === name);
  const last = theirs?.[theirs.length - 1]?.id ?? 0;
  useEffect(() => {
    if (!name || isPanel || !last) return undefined;
    let done = false;
    const read = () => {
      if (done || document.hidden || !document.hasFocus()) return;
      done = true;
      markRead(name, last);
    };
    read();
    window.addEventListener('focus', read);
    return () => window.removeEventListener('focus', read);
    // Also when it was counted after it was read
  }, [name, isPanel, last, unread]);

  useEffect(() => {
    if (name || !room) return undefined;
    const see = () => {
      if (!document.hidden && document.hasFocus()) seeMentions(room);
    };
    see();
    window.addEventListener('focus', see);
    return () => window.removeEventListener('focus', see);
  }, [name, room, mentions]);

  // It was deleted meanwhile.
  const isGone =
    !!answering && !room?.messages.some(({ id }) => id === answering.id);
  useEffect(() => {
    if (isGone) setAnswering(null);
  }, [isGone]);

  if (!room) {
    if (status === 'loading') {
      return (
        <div aria-hidden className="flex-1 px-[var(--side,32px)] pt-3">
          <div className="skeleton h-6 w-40" />
          {[56, 72, 40, 64].map((width) => (
            <div key={width} className="mt-8 flex gap-3">
              <div className="skeleton h-10 w-10 !rounded-lg" />
              <div className="flex-1">
                <div className="skeleton h-4 w-32" />
                <div
                  className="skeleton mt-3 h-4"
                  style={{ width: `${width}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      );
    }
    const texts = {
      nobody: [
        `@${name} can't be found`,
        'They may have made their profile private, or changed their username.',
      ],
      missing: ['Not available yet', "Chat isn't turned on for Reimi yet."],
      error: [
        "The chat couldn't be loaded",
        'Check your connection, or try again in a minute.',
      ],
    };
    const [title, text] = texts[status === 'there' ? 'error' : status];
    return (
      <div className="flex-1 px-[var(--side,32px)]">
        <Notice
          title={title}
          action={
            status === 'error' && (
              <button type="button" className="btn btn-primary" onClick={retry}>
                Try again
              </button>
            )
          }
        >
          {text}
        </Notice>
      </div>
    );
  }

  const { other } = room;
  let called = 'Chat of everyone';
  let field = 'Message everyone';
  let empty = 'Nobody said anything this week. Say hello.';
  if (other) {
    called = `Chat with ${other.name}`;
    field = `Message ${other.name}`;
    empty = 'Nothing yet. Only the two of you see what you write here.';
  } else if (isPanel) {
    called = 'Chat';
    field = 'Message';
    empty = 'Say something. It is gone when everyone has left.';
  }
  const nameOf = (username: string) => room.people[username]?.name ?? username;
  const itemsFor = (message: Message): MenuItem[] => {
    const { username } = message;
    const isMine = username === me;
    const reply = room.refusal
      ? []
      : [{ label: 'Reply', onSelect: () => setAnswering(message) }];
    const copy = {
      label: 'Copy text',
      onSelect: () => {
        navigator.clipboard
          .writeText(message.words)
          .then(() => say('Copied'))
          .catch(console.error);
      },
    };
    const del = {
      label: 'Delete',
      hold: true,
      onSelect: () => remove(message),
    };
    if (isMine) return [...reply, copy, del];
    const items: MenuItem[] = [
      ...reply,
      copy,
      ...(isPanel
        ? []
        : [
            {
              label: 'Open profile',
              onSelect: () => navigate(`/people/${username}`),
            },
          ]),
      { label: 'Report', onSelect: () => setReporting(message) },
    ];
    if (room.mod && !name) {
      items.push({ ...del, separated: true });
      if (!room.people[username]?.mod) {
        items.push(
          ...MUTES.map(({ label, hours }, i) => ({
            label,
            heading: i ? undefined : 'Mute',
            onSelect: async () => {
              if (await mute(username, hours)) say(`@${username} is muted`);
            },
          })),
        );
      }
    }
    return items;
  };

  return (
    <section
      aria-label={called}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <header
        hidden={isPanel}
        className="flex min-h-14 shrink-0 items-center gap-3 border-b border-line/70 px-8 pb-3 [&[hidden]]:hidden"
      >
        {other ? (
          <Link
            to={`/people/${other.username}`}
            className="group flex min-w-0 items-center gap-3"
          >
            <Avatar
              src={other.picture}
              name={other.name}
              className="h-10 w-10 shrink-0 !rounded-lg !bg-surface [&_bdi]:text-base"
            />
            <span className="min-w-0">
              <bdi className="block truncate font-semibold leading-5 underline-offset-4 group-hover:underline">
                {other.name}
              </bdi>
              <span className="flex items-center gap-2 text-sm leading-5 text-muted">
                @{other.username}
                <Status username={other.username} />
              </span>
            </span>
          </Link>
        ) : (
          <div>
            <h2 className="font-semibold leading-5">Everyone</h2>
            <p className="text-sm leading-5 text-muted">
              Anyone with an account can read this. Kept for a week.
            </p>
          </div>
        )}
      </header>
      <Messages
        room={room}
        sending={sending}
        me={me}
        target={target}
        answering={answering?.id}
        onReply={
          room.refusal
            ? undefined
            : (message) =>
                setAnswering((now) => (now?.id === message.id ? null : message))
        }
        isStill={isPanel}
        empty={empty}
        onMenu={(e, message) => {
          e.preventDefault();
          const box = e.currentTarget.getBoundingClientRect();
          const at =
            e.type === 'contextmenu'
              ? { x: e.clientX, y: e.clientY }
              : { x: box.left, y: box.bottom + 4 };
          setMenu({ at, message });
        }}
        onOlder={older}
      />
      <div className="shrink-0 px-[var(--side,32px)]">
        {room.refusal ? (
          <Refused room={room} />
        ) : (
          <Composer
            room={name}
            label={field}
            me={me}
            people={name ? [] : [...Object.values(room.people), ...around]}
            answering={
              answering && {
                id: answering.id,
                name: nameOf(answering.username),
                words: answering.words,
              }
            }
            onCancelAnswer={() => setAnswering(null)}
            onSend={async (words) => {
              const to = answering;
              setAnswering(null);
              const wrong = await send(
                words,
                me,
                to
                  ? {
                      id: to.id,
                      username: to.username,
                      name: nameOf(to.username),
                      words: to.words,
                    }
                  : undefined,
              );
              // Back too, with the words
              if (wrong && to) setAnswering((now) => now ?? to);
              return wrong;
            }}
          />
        )}
      </div>
      {menu && (
        <Menu at={menu.at} onClose={close} items={itemsFor(menu.message)} />
      )}
      <ReportMessage
        message={reporting}
        isPrivate={!!name}
        onClose={() => setReporting(null)}
      />
    </section>
  );
}
