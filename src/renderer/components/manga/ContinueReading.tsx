import ReadingCard from './ReadingCard';
import useContinueMenu from '../continue/useContinueMenu';
import Row from '../ui/Row';
import { useReading } from '../../lib/continue';

const MAX_ITEMS = 20;

/** What was left in the middle on one source, most recent first */
export default function ContinueReading({ source }: { source: string }) {
  const items = useReading()
    .filter(({ key }) => key.startsWith(`${source}/`))
    .slice(0, MAX_ITEMS);
  const { openMenu, openKey, menu } = useContinueMenu();

  if (items.length === 0) return null;

  return (
    <>
      <Row title="Continue reading">
        {items.map((item) => (
          <li key={item.key}>
            <ReadingCard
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
