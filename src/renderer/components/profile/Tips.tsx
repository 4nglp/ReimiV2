import TitleItem from './TitleItem';
import Row from '../ui/Row';
import useDetails from '../useDetails';
import { usePlaces } from '../../lib/continue';
import { usePosters } from '../../lib/posters';
import { safeDecode } from '../../lib/text';
import { library } from '../../lib/store';
import { offersOf, putAway, tips } from '../../lib/tips';

/** What friends recommend, until it is started, kept or removed */
export default function Tips() {
  const all = tips.use();
  const kept = library.use();
  const placeOf = usePlaces();
  const posterOf = usePosters();
  const { ask, details } = useDetails();
  const paths = new Set(kept.map(({ path }) => safeDecode(path)));
  const offers = offersOf(all).filter(
    ({ title, path, coverURL }) =>
      !paths.has(safeDecode(path)) &&
      !placeOf({ title, path, posterURL: coverURL }),
  );
  return (
    <>
      {offers.length > 0 && (
        <Row title="Recommended by friends">
          {offers.map((offer) => (
            <TitleItem
              key={offer.path}
              title={offer.title}
              path={offer.path}
              coverURL={posterOf(offer.coverURL, offer.path)}
              note={`From ${offer.names.join(', ')}`}
              below={
                offer.note && (
                  <bdi className="mt-1 line-clamp-2 text-sm leading-5 text-muted [overflow-wrap:anywhere]">
                    “{offer.note}”
                  </bdi>
                )
              }
              onAsk={(e) =>
                ask(e, { title: offer, putAway: () => putAway(offer) })
              }
            />
          ))}
        </Row>
      )}
      {details}
    </>
  );
}
