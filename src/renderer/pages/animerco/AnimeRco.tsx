import ContinueWatching from '../../components/anime/ContinueWatching';
import LatestEpisodes from '../../components/anime/LatestEpisodes';
import Genres from '../../components/Genres';
import NothingShown from '../../components/NothingShown';
import Rankings from '../../components/Rankings';
import { useSections } from '../../sources/shown';
import { BannerSkeleton } from '../../components/banner/Banner';
import Featured, { Feature } from '../../components/banner/Featured';
import { useLoad } from '../../lib/load';
import { episodeOf, watchPath } from '../../lib/watching';
import {
  AnimeSeason,
  AnimeSource,
  animeSources,
  getAniZoneFeatured,
  getFeatured,
  getShahiidFeatured,
} from '../../sources/anime';

function toFeature(season: AnimeSeason, about: string): Feature {
  const newest = season.eps[season.eps.length - 1];
  const [first] = season.eps;
  return {
    key: season.path,
    title: season.title,
    about,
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
    start: first && (async () => watchPath('', first.path)),
  };
}

const sources: Record<
  AnimeSource,
  { featured: () => Promise<AnimeSeason[]>; about: (path: string) => string }
> = {
  anizone: {
    featured: getAniZoneFeatured,
    about: (path) => `/anizone/seasons/${path}`,
  },
  animerco: {
    featured: getFeatured,
    about: (path) => `/animerco/seasons/${path}`,
  },
  shahiid: {
    featured: getShahiidFeatured,
    about: (path) => `/shahiid/seasons/${encodeURIComponent(path)}`,
  },
};

/** Mount with a `key` per source */
export default function AnimeHome({ source }: { source: AnimeSource }) {
  const { featured, about } = sources[source];
  const { has, none } = useSections();
  const { data, error } = useLoad(
    has('banner') ? `featured:${source}` : null,
    featured,
  );

  return (
    <div className="px-8 pb-16 pt-6">
      {data && data.length > 0 && (
        <Featured
          heading={`Featured on ${animeSources[source]}`}
          items={data.map((season) => toFeature(season, about(season.path)))}
          kind="anime"
          verb="Watch"
        />
      )}
      {/* If this fails the episodes below fail too, and say so once. */}
      {has('banner') && !data && !error && <BannerSkeleton />}
      {has('continue') && <ContinueWatching source={source} />}
      {none && <NothingShown />}
      <Rankings source={source} />
      <Genres source={source}>
        <LatestEpisodes key={source} source={source} />
      </Genres>
    </div>
  );
}
