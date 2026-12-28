import { Link } from 'react-router-dom';
import Avatar from './Avatar';
import Status from './Status';
import { Found } from '../../lib/people';
import { useStatus } from '../../lib/presence';

/** Someone in a list, which leads to their profile */
export default function FoundPerson({
  person,
  note = '',
  small = false,
  onOpen,
}: {
  person: Found;
  /** What they are to whoever looks */
  note?: string;
  /** For the library */
  small?: boolean;
  onOpen?: () => void;
}) {
  const { username, name, bio, picture } = person;
  const isOnline = useStatus(username) !== undefined;
  return (
    <li data-tour="person" className="min-w-0">
      <Link
        to={`/people/${username}`}
        onClick={onOpen}
        className="flex h-full items-center gap-4 rounded-xl p-3 transition-colors duration-150 hover:bg-surface"
      >
        <Avatar
          src={picture}
          name={name}
          className={`!rounded-lg ${small ? 'h-12 w-12 [&_bdi]:text-lg' : 'h-16 w-16 [&_bdi]:text-2xl'}`}
        />
        <span className="min-w-0 flex-1">
          <bdi className="block truncate font-semibold leading-6">{name}</bdi>
          {!small && (
            <span className="block truncate text-sm leading-5 text-muted">
              @{username}
              {note && `, ${note}`}
            </span>
          )}
          <Status username={username} className="mt-0.5 text-sm leading-5" />
          {bio && !isOnline && (
            <bdi className="mt-0.5 block truncate text-sm leading-5 text-ink/80">
              {bio}
            </bdi>
          )}
        </span>
      </Link>
    </li>
  );
}
