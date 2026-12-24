import GoingCard from './GoingCard';
import useContinueMenu from './useContinueMenu';
import Row from '../ui/Row';
import { Going } from '../../lib/continue';
import { useRefreshed } from '../../lib/marks';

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
  const { openMenu, openKey, menu } = useContinueMenu();
  useRefreshed(items);
  if (items.length === 0) return null;

  return (
    <>
      <Row title={title}>
        {items.map((item) => (
          <li key={item.key}>
            <GoingCard
              item={item}
              menuOpen={openKey === item.key}
              onMenu={openMenu}
            />
          </li>
        ))}
      </Row>
      {menu}
    </>
  );
}
