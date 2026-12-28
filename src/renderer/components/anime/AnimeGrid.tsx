import { MouseEvent } from 'react';
import EpisodeCard from './EpisodeCard';
import EpisodeCardSkeleton from './EpisodeCardSkeleton';
import Fans from '../profile/Fans';
import DetailsButton from '../ui/DetailsButton';
import useDetails from '../useDetails';
import { Fan, useFans } from '../../lib/circle';
import { AnimeResult } from '../../sources/anime';

const grid = 'grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-6';

export function AnimeCard({
  anime,
  fans,
  onAsk,
}: {
  anime: AnimeResult;
  fans: Fan[];
  onAsk: (e: MouseEvent) => void;
}) {
  return (
    <div
      data-tour="card"
      className="group/entry relative"
      onContextMenu={onAsk}
    >
      <EpisodeCard
        to={anime.to}
        title={anime.title}
        posterURL={anime.posterURL}
        episode={anime.note}
      />
      <Fans fans={fans} />
      <DetailsButton title={anime.title} onAsk={onAsk} />
    </div>
  );
}

/** Anime by their covers */
export default function AnimeGrid({ entries }: { entries: AnimeResult[] }) {
  const { ask, details } = useDetails();
  const fansOf = useFans();
  const askAbout = (e: MouseEvent, { title, to, posterURL }: AnimeResult) =>
    ask(e, { title: { title, path: to, coverURL: posterURL } });
  return (
    <>
      <div className={grid}>
        {entries.map((anime) => (
          <AnimeCard
            key={anime.to}
            anime={anime}
            fans={fansOf(anime.to, anime.title)}
            onAsk={(e) => askAbout(e, anime)}
          />
        ))}
      </div>
      {details}
    </>
  );
}

export function AnimeGridSkeleton({ count }: { count: number }) {
  return (
    <div className={grid}>
      {Array.from({ length: count }, (_, i) => (
        <EpisodeCardSkeleton key={i} />
      ))}
    </div>
  );
}
