import FoundPerson from './FoundPerson';
import { circle, inCircle } from '../../lib/circle';
import { useSuggested } from '../../lib/people';

/** A few to begin with, picked by whoever runs Reimi, without those known */
export default function Suggested() {
  const people = circle.use()?.people;
  const { data } = useSuggested();
  const list = data?.filter(({ username }) => !inCircle(people, username));
  if (!list?.length) return null;
  return (
    <section aria-label="Suggested" className="mb-10">
      <h2 className="mb-3 font-heading text-2xl font-semibold">Suggested</h2>
      <ul className="-mx-3 grid gap-3 xl:grid-cols-2">
        {list.map((person) => (
          <FoundPerson key={person.username} person={person} />
        ))}
      </ul>
    </section>
  );
}
