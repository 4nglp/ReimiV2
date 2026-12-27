import { Link } from 'react-router-dom';
import Avatar from './Avatar';
import { Fan } from '../../lib/circle';

const MOST = 3;

const textOf = ({ name, note }: Fan) => (note ? `${name}, ${note}` : name);

/** Over a cover: the pictures of those one follows who have it too */
export default function Fans({ fans }: { fans: Fan[] }) {
  if (!fans.length) return null;
  const shown = fans.slice(0, MOST);
  const more = fans.length - shown.length;
  const names = fans.map(textOf).join('\n');
  return (
    <span
      role="img"
      aria-label={`On the profile of ${fans.map(({ name }) => name).join(', ')}`}
      title={names}
      className="absolute start-2 top-2 flex"
    >
      {shown.map(({ username, name, picture }) => (
        <Avatar
          key={username}
          src={picture}
          name={name}
          className="-me-2 h-8 w-8 !rounded-full !bg-line ring-2 ring-black [&_bdi]:text-[13px]"
        />
      ))}
      {more > 0 && (
        <span className="relative flex h-8 min-w-8 items-center justify-center rounded-full bg-line px-1.5 text-[13px] font-semibold tabular-nums ring-2 ring-black">
          +{more}
        </span>
      )}
    </span>
  );
}

/** On a chapter or an episode: those who are at it */
export function FansHere({
  fans,
  className = '',
}: {
  fans: Fan[];
  className?: string;
}) {
  if (!fans.length) return null;
  const names = fans.map(({ name }) => name).join(', ');
  const text = `${names} ${fans.length > 1 ? 'are' : 'is'} here`;
  const more = fans.length - MOST;
  return (
    <span
      role="img"
      aria-label={text}
      title={text}
      className={`flex shrink-0 items-center ps-0.5 ${className}`}
    >
      {fans.slice(0, MOST).map(({ username, name, picture }) => (
        <Avatar
          key={username}
          src={picture}
          name={name}
          className="-me-1.5 h-6 w-6 !rounded-full !bg-line ring-2 ring-black last:me-0 [&_bdi]:-mx-2 [&_bdi]:text-[11px]"
        />
      ))}
      {more > 0 && (
        <span className="ms-2.5 text-xs font-semibold tabular-nums">
          +{more}
        </span>
      )}
    </span>
  );
}

const MOST_NAMED = 4;

/** On its page: who they are and how far, each a way to their profile */
export function FanList({ fans }: { fans: Fan[] }) {
  if (!fans.length) return null;
  const more = fans.length - MOST_NAMED;
  return (
    <ul
      aria-label="People you follow who have this"
      className="flex flex-wrap items-center gap-x-6 gap-y-3"
    >
      {fans.slice(0, MOST_NAMED).map((fan) => (
        <li key={fan.username} className="min-w-0 max-w-64">
          <Link
            to={`/people/${fan.username}`}
            className="group flex items-center gap-2.5 rounded-full"
          >
            <Avatar
              src={fan.picture}
              name={fan.name}
              className="h-9 w-9 !rounded-full !bg-line [&_bdi]:text-sm"
            />
            <span className="min-w-0 leading-5">
              <bdi className="block truncate text-sm font-medium underline-offset-4 group-hover:underline">
                {fan.name}
              </bdi>
              <span className="block truncate text-[13px] text-muted">
                {fan.note || 'Favorite'}
              </span>
            </span>
          </Link>
        </li>
      ))}
      {more > 0 && (
        <li
          title={fans.slice(MOST_NAMED).map(textOf).join('\n')}
          className="text-sm text-muted"
        >
          and {more} more
        </li>
      )}
    </ul>
  );
}
