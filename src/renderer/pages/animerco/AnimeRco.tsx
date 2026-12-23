import ContinueWatching from '../../components/anime/ContinueWatching';
import LatestEpisodes from '../../components/anime/LatestEpisodes';
import Shelf, { Book, ShelfSkeleton } from '../../components/Shelf';
import { useLoad } from '../../lib/load';
import { episodeOf, watchPath } from '../../lib/watching';
import { AnimeSeason, getFeatured } from '../../sources/anime';

function toBook(season: AnimeSeason): Book {
  const newest = season.eps[season.eps.length - 1];
  return {
    to: `/animerco/seasons/${season.path}`,
    title: season.title,
    posterURL: season.posterURL,
    byline: season.studio,
    description: season.description,
    newest: newest && {
      to: watchPath('', newest.path),
      label: episodeOf(newest.path),
    },
  };
}

export default function AnimeRco() {
  const { data, error } = useLoad('featured:animerco', getFeatured);

  return (
    <div className="px-8 pb-16 pt-4">
      {data && data.length > 0 && (
        <Shelf
          heading="Featured on Animerco"
          books={data.map(toBook)}
          open="View episodes"
          verb="Watch"
        />
      )}
      {/* If this fails the episodes below fail too, and say so once. */}
      {!data && !error && <ShelfSkeleton />}
      <ContinueWatching />
      <LatestEpisodes />
    </div>
  );
}
