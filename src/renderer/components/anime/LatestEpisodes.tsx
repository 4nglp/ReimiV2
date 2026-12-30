import EpisodeCard from './EpisodeCard';
import EpisodeCardSkeleton from './EpisodeCardSkeleton';
import useDetails from '../useDetails';
import Fans from '../profile/Fans';
import Pagination from '../ui/Pagination';
import { LoadError, Message, Outdated } from '../ui/States';
import DetailsButton from '../ui/DetailsButton';
import { useFans } from '../../lib/circle';
import usePages from '../../lib/pages';
import { spoilerId, useHiddenEpisode } from '../../lib/spoilers';
import { safeDecode } from '../../lib/text';
import { watchPath } from '../../lib/watching';
import {
  AnimeSource,
  EPISODES_PER_PAGE,
  animeSources,
  getLatest,
} from '../../sources/anime';

const grid = 'grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-4';

/** Mount with a `key` per source */
export default function LatestEpisodes({ source }: { source: AnimeSource }) {
  const {
    section,
    page,
    last,
    shown,
    waiting,
    error,
    outdated,
    retry,
    turnTo,
  } = usePages(`latest:${source}`, (n) => getLatest(source, n));

  const { ask, details } = useDetails();
  const fansOf = useFans();
  const isHidden = useHiddenEpisode();

  return (
    <section ref={section} className="scroll-mt-16 pt-2">
      <h2 className="mb-4 font-heading text-2xl font-semibold">
        Latest episodes
      </h2>
      {outdated && <Outdated source={animeSources[source]} retry={retry} />}
      {error && <LoadError source={animeSources[source]} retry={retry} />}
      {!error && !shown && (
        <div className={grid}>
          {Array.from({ length: EPISODES_PER_PAGE }, (_, i) => (
            <EpisodeCardSkeleton key={i} wide />
          ))}
        </div>
      )}
      {!error && shown && (
        <div
          aria-busy={waiting}
          className={`transition-opacity duration-200 ${waiting ? 'pointer-events-none opacity-40' : ''}`}
        >
          {shown.entries.length === 0 ? (
            <Message title="No more episodes">
              The source has nothing on this page. Go back to an earlier one.
            </Message>
          ) : (
            <div className={grid}>
              {shown.entries.map((entry) => (
                <div
                  key={entry.path}
                  data-tour="card"
                  className="group/entry relative"
                  onContextMenu={(e) => ask(e, { source, episode: entry })}
                >
                  <EpisodeCard
                    to={watchPath('', safeDecode(entry.path))}
                    opening={{
                      title: entry.title,
                      // Shahiid's are covers; the card finds the picture.
                      [source === 'shahiid' ? 'coverURL' : 'pictureURL']:
                        entry.coverURL,
                    }}
                    title={entry.title}
                    posterURL={entry.coverURL}
                    episode={entry.caption}
                    hidden={
                      isHidden(safeDecode(entry.path), entry.title) &&
                      spoilerId('', safeDecode(entry.path))
                    }
                    wide
                  />
                  <Fans fans={fansOf(`/${source}`, entry.title)} />
                  <DetailsButton
                    title={entry.title}
                    onAsk={(e) => ask(e, { source, episode: entry })}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {(shown || page > 1) && (
        <Pagination page={page} last={last} onChange={turnTo} />
      )}
      {details}
    </section>
  );
}
