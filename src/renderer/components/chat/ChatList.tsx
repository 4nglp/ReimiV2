import { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import Avatar from '../profile/Avatar';
import { chats } from '../../lib/chat';
import { circle, isFriend } from '../../lib/circle';
import { around } from '../../lib/presence';
import { ago } from '../../lib/text';

function Line({
  to,
  name,
  under,
  picture,
  isOnline = false,
  unread = 0,
  at,
}: {
  to: string;
  name: string;
  under: ReactNode;
  picture?: string;
  isOnline?: boolean;
  unread?: number;
  /** When it was written */
  at?: number;
}) {
  return (
    <li>
      <NavLink
        to={to}
        end
        className={({ isActive }) =>
          `flex items-center gap-3 rounded-xl p-2 -outline-offset-2 transition-colors duration-150 ${isActive ? 'bg-line/80' : 'hover:bg-surface'}`
        }
      >
        <span className="relative shrink-0">
          <Avatar
            src={picture}
            name={name}
            className="h-11 w-11 !rounded-lg !bg-line [&_bdi]:text-lg"
          />
          {isOnline && (
            <span
              role="img"
              aria-label="Online"
              className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-paper bg-ink"
            />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <bdi
              className={`min-w-0 flex-1 truncate text-[15px] leading-5 ${unread ? 'font-semibold' : 'font-medium'}`}
            >
              {name}
            </bdi>
            {!!at && (
              <span className="shrink-0 text-xs text-muted">
                {ago(at).replace(/ ago$/, '')}
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span
              className={`min-w-0 flex-1 truncate text-sm leading-5 ${unread ? 'text-ink' : 'text-muted'}`}
            >
              {under}
            </span>
            {unread > 0 && (
              <span
                role="img"
                aria-label={`${unread} new`}
                className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-semibold tabular-nums leading-none text-paper"
              >
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </span>
        </span>
      </NavLink>
    </li>
  );
}

/** The room of everyone, those one wrote with, and friends to write to */
export default function ChatList() {
  const now = chats.use();
  const here = around.use();
  const known = now?.chats ?? [];
  const [mention] = now?.mentions ?? [];
  const people = circle.use()?.people ?? [];
  const others = people.filter(
    (one) =>
      isFriend(one) && !known.some(({ username }) => username === one.username),
  );
  return (
    <nav
      data-tour="chats"
      aria-label="Chats"
      className="flex w-72 shrink-0 flex-col overflow-y-auto overscroll-contain border-e border-line/70 px-3 pb-6 [scrollbar-width:none]"
    >
      <h1 className="px-2 pb-4 pt-6 font-heading text-3xl font-semibold">
        Chat
      </h1>
      <ul className="flex flex-col gap-0.5">
        <Line
          to="/chat"
          name="Everyone"
          unread={now?.mentions.length}
          under={
            mention ? (
              <>
                <bdi>{mention.name}</bdi>{' '}
                {mention.answered ? 'replied to you' : 'mentioned you'}
              </>
            ) : (
              'All of Reimi'
            )
          }
        />
        {now?.mod && (
          <Line
            to="/chat/-/reports"
            name="Reports"
            under="For moderators"
            unread={now.reports}
          />
        )}
      </ul>
      {(known.length > 0 || others.length > 0) && (
        <h2 className="px-2 pb-2 pt-6 text-[13px] font-medium">Friends</h2>
      )}
      <ul className="flex flex-col gap-0.5">
        {known.map((one) => (
          <Line
            key={one.username}
            to={`/chat/${one.username}`}
            name={one.name}
            picture={one.picture}
            isOnline={here.has(one.username)}
            unread={one.unread}
            at={one.at}
            under={
              <>
                {one.mine && 'You: '}
                <bdi>{one.words}</bdi>
              </>
            }
          />
        ))}
        {others.map((one) => (
          <Line
            key={one.username}
            to={`/chat/${one.username}`}
            name={one.name}
            picture={one.picture}
            isOnline={here.has(one.username)}
            under={`@${one.username}`}
          />
        ))}
      </ul>
      {!known.length && !others.length && (
        <p className="px-2 pt-6 text-sm leading-6 text-muted">
          You can write to someone in private once you both follow each other.
        </p>
      )}
    </nav>
  );
}
