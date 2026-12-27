import TitleItem from './TitleItem';
import Row from '../ui/Row';
import useDetails from '../useDetails';
import { inCommon } from '../../lib/common';
import { useHistory } from '../../lib/continue';
import { Person } from '../../lib/people';
import { usePosters } from '../../lib/posters';
import { favorites, library } from '../../lib/store';

/** On someone's profile: the titles there that one has too */
export default function InCommon({
  person,
  ask,
}: {
  person: Person;
  ask: ReturnType<typeof useDetails>['ask'];
}) {
  const history = useHistory();
  const hearts = favorites.use();
  const kept = library.use();
  const posterOf = usePosters();
  const items = inCommon(
    [...person.watched, ...person.read, ...person.favorites],
    [
      ...history.map(({ title, about, label }) => ({
        title,
        path: about,
        label,
      })),
      ...hearts,
      ...kept,
    ],
  );
  if (!items.length) return null;
  return (
    <Row title="You both have">
      {items.map((item) => (
        <TitleItem
          key={item.path}
          title={item.title}
          path={item.path}
          note={item.note}
          coverURL={posterOf(item.coverURL, item.path)}
          onAsk={(e) => ask(e, { title: item })}
        />
      ))}
    </Row>
  );
}
