import { useEffect } from 'react';
import WatchingCard from './WatchingCard';
import useContinueMenu from '../continue/useContinueMenu';
import Row from '../ui/Row';
import { useWatching } from '../../lib/continue';
import { refreshAll } from '../../lib/marks';

const MAX_ITEMS = 12;

/** Anime left in the middle, or with an episode after the last one watched */
export default function ContinueWatching() {
  const items = useWatching().slice(0, MAX_ITEMS);
  const { openMenu, openKey, menu } = useContinueMenu();

  const keys = items.map(({ key }) => key).join('|');
  useEffect(() => {
    let active = true;
    if (keys) refreshAll(keys.split('|'), () => active);
    return () => {
      active = false;
    };
  }, [keys]);

  if (items.length === 0) return null;

  return (
    <>
      <Row title="Continue watching" wide>
        {items.map((item) => (
          <li key={item.key}>
            <WatchingCard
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
