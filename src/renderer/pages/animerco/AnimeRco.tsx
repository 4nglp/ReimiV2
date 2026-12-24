import ContinueWatching from '../../components/anime/ContinueWatching';
import LatestEpisodes from '../../components/anime/LatestEpisodes';
import { BannerSkeleton } from '../../components/banner/Banner';
import Featured, { Feature } from '../../components/banner/Featured';
import { useLoad } from '../../lib/load';
import { episodeOf, watchPath } from '../../lib/watching';
import { AnimeSeason, getFeatured } from '../../sources/anime';

function toFeature(season: AnimeSeason): Feature {
  const newest = season.eps[season.eps.length - 1];
  return {
    key: season.path,
    title: season.title,
    about: `/animerco/seasons/${season.path}`,
    aboutLabel: 'all episodes',
    coverURL: season.posterURL,
    bannerURL: season.bannerURL,
    animeId: season.malId,
    description: season.description,
    facts: [season.type, season.status, season.aired, season.score],
    genres: season.genres,
    newest: newest && {
      to: watchPath('', newest.path),
      label: episodeOf(newest.path),
    },
  };
}

export default function AnimeRco() {
  const { data, error } = useLoad('featured:animerco', getFeatured);

  return (
    <div className="px-8 pb-16 pt-6">
      {data && data.length > 0 && (
        <Featured
          heading="Featured on Animerco"
          items={data.map(toFeature)}
          kind="anime"
          verb="Watch"
        />
      )}
      {/* If this fails the episodes below fail too, and say so once. */}
      {!data && !error && <BannerSkeleton />}
      <ContinueWatching />
      <LatestEpisodes />
    </div>
  );
}
