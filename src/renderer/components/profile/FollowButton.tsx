import { circle, follow, inCircle } from '../../lib/circle';
import { online } from '../../lib/online';
import { Found } from '../../lib/people';

/** Nothing until it is known whether one does already */
export default function FollowButton({ person }: { person: Found }) {
  const now = circle.use();
  const isOnline = online.use();
  if (!now) return null;
  const known = inCircle(now.people, person.username);
  if (!known?.follows) {
    return (
      <button
        type="button"
        disabled={!isOnline}
        onClick={() => follow(person, true)}
        className="btn btn-primary min-w-32"
      >
        {known?.followed ? 'Follow back' : 'Follow'}
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={!isOnline}
      onClick={() => follow(person, false)}
      className="group btn btn-quiet min-w-32"
    >
      {/* Says what a click does once it is pointed at */}
      <span className="group-hover:hidden group-focus-visible:hidden">
        {known.followed ? 'Friends' : 'Following'}
      </span>
      <span className="hidden group-hover:inline group-focus-visible:inline">
        Unfollow
      </span>
    </button>
  );
}
