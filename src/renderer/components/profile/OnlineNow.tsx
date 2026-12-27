import { Link } from 'react-router-dom';
import FoundPerson from './FoundPerson';
import { circle, isFriend } from '../../lib/circle';
import { around } from '../../lib/presence';

const MOST = 6;

/** In the library: those one follows who have the app open, friends first */
export default function OnlineNow() {
  const here = around.use();
  const people = (circle.use()?.people ?? [])
    .filter(({ follows, username }) => follows && here.has(username))
    .sort(
      (a, b) =>
        Number(isFriend(b)) - Number(isFriend(a)) ||
        Number(!!here.get(b.username)) - Number(!!here.get(a.username)),
    );
  if (!people.length) return null;
  return (
    <section aria-label="Online now" className="mb-12">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 className="font-heading text-2xl font-semibold">Online now</h2>
        {people.length > MOST && (
          <Link
            to="/people"
            className="text-sm font-medium text-muted hover:text-ink"
          >
            All {people.length}
          </Link>
        )}
      </div>
      <ul className="-mx-3 grid grid-cols-2 gap-x-3 gap-y-1 xl:grid-cols-3">
        {people.slice(0, MOST).map((person) => (
          <FoundPerson key={person.username} person={person} small />
        ))}
      </ul>
    </section>
  );
}
