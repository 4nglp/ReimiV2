import GoingCard from './GoingCard';
import Row from '../ui/Row';
import useDetails from '../useDetails';
import { Going } from '../../lib/continue';
import useRefreshed from '../../lib/refresh';

const MAX_ITEMS = 12;

/** What was left in the middle on one site, most recent first */
export default function ContinueRow({
  title,
  items: all,
}: {
  title: string;
  items: Going[];
}) {
  const items = all.slice(0, MAX_ITEMS);
  const { ask, details } = useDetails();
  useRefreshed(items);
  if (items.length === 0) return null;

  return (
    <>
      <Row title={title}>
        {items.map((item) => (
          <li key={item.key}>
            <GoingCard item={item} onAsk={(e) => ask(e, { going: item })} />
          </li>
        ))}
      </Row>
      {details}
    </>
  );
}
