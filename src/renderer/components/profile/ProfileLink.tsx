import { NavLink } from 'react-router-dom';
import Avatar from './Avatar';
import { hasCloud } from '../../lib/cloud';
import { useMe } from '../../lib/me';
import { online } from '../../lib/online';
import { syncing } from '../../lib/sync';

/** At the bottom of the sidebar: who uses the app, and whether it is saved */
export default function ProfileLink() {
  const { name = 'Your profile', picture, user } = useMe();
  const { failed } = syncing.use();
  const isOnline = online.use();

  let state = 'View profile';
  if (hasCloud && !user) state = 'Log in to save it';
  else if (user?.expired) state = 'You were logged out';
  else if (!isOnline) state = "You're offline";
  else if (user && failed) state = "Couldn't save";

  return (
    <NavLink
      to="/profile"
      title={name}
      draggable={false}
      className={({ isActive }) =>
        `group flex h-14 items-center gap-3 rounded-xl px-2 -outline-offset-2 transition-colors duration-150 [@media(max-height:900px)]:h-12 ${isActive ? 'bg-line/80' : 'hover:bg-surface'}`
      }
    >
      <Avatar
        src={picture}
        name={name}
        className="h-10 w-10 !rounded-lg [@media(max-height:900px)]:h-9 [@media(max-height:900px)]:w-9 [&_bdi]:text-base"
      />
      <span className="min-w-0 flex-1">
        <bdi className="block truncate text-sm font-semibold leading-5">
          {name}
        </bdi>
        <span className="block truncate text-xs leading-4 text-muted transition-colors duration-150 group-hover:text-ink/80">
          {state}
        </span>
      </span>
    </NavLink>
  );
}
