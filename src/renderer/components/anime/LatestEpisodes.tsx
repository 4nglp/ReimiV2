import { useCallback, useState } from 'react';
import EpisodeCard from './EpisodeCard';
import EpisodeCardSkeleton from './EpisodeCardSkeleton';
import EpisodeDetails from './EpisodeDetails';
import Pagination from '../ui/Pagination';
import { LoadError, Message, Outdated } from '../ui/States';
import { MoreIcon } from '../ui/icons';
import usePages from '../../lib/pages';
import { safeDecode } from '../../lib/text';
import { watchPath } from '../../lib/watching';
import {
  AnimeSource,
  EPISODES_PER_PAGE,
  LatestEpisode,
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

  const [asked, setAsked] = useState<LatestEpisode | null>(null);
  const close = useCallback(() => setAsked(null), []);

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
                  className="group/entry relative"
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setAsked(entry);
                  }}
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
                    wide
                  />
                  <button
                    type="button"
                    aria-label={`About ${entry.title}`}
                    aria-haspopup="dialog"
                    title="Details"
                    onClick={() => setAsked(entry)}
                    className="absolute end-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 opacity-0 transition-[opacity,color,background-color,transform] duration-150 hover:bg-ink hover:text-paper focus-visible:opacity-100 active:scale-95 group-hover/entry:opacity-100"
                  >
                    <MoreIcon aria-hidden className="h-5 w-5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {(shown || page > 1) && (
        <Pagination page={page} last={last} onChange={turnTo} />
      )}
      <EpisodeDetails source={source} episode={asked} onClose={close} />
    </section>
  );
}
