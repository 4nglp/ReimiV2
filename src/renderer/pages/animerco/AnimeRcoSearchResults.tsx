import { MouseEvent } from 'react';
import { useLocation } from 'react-router-dom';
import EpisodeCard from '../../components/anime/EpisodeCard';
import EpisodeCardSkeleton from '../../components/anime/EpisodeCardSkeleton';
import Fans from '../../components/profile/Fans';
import DetailsButton from '../../components/ui/DetailsButton';
import { LoadError, Message } from '../../components/ui/States';
import useDetails from '../../components/useDetails';
import { useFans } from '../../lib/circle';
import { useLoad } from '../../lib/load';
import {
  AnimeResult,
  AnimeSource,
  animeSources,
  findAnime,
} from '../../sources/anime';

export default function SearchPage({ source }: { source: AnimeSource }) {
  const { search } = useLocation();
  const query = new URLSearchParams(search).get('q')?.trim() ?? '';
  const { data, error, retry } = useLoad(
    query ? `results:${source}:${query}` : null,
    () => findAnime(source, query),
  );
  const { ask, details } = useDetails();
  const fansOf = useFans();
  const askAbout = (e: MouseEvent, { title, to, posterURL }: AnimeResult) =>
    ask(e, { title: { title, path: to, coverURL: posterURL } });

  return (
    <div className="px-8 pb-16 pt-6">
      <h1 className="mb-8 font-heading text-3xl font-semibold">
        Results for “<bdi>{query}</bdi>”
      </h1>
      {error && <LoadError source={animeSources[source]} retry={retry} />}
      {data?.length === 0 && (
        <Message title="No results">Try a single word from the title.</Message>
      )}
      <div className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-6">
        {data?.map((anime) => (
          <div
            key={anime.to}
            className="group/entry relative"
            onContextMenu={(e) => askAbout(e, anime)}
          >
            <EpisodeCard
              to={anime.to}
              title={anime.title}
              posterURL={anime.posterURL}
              episode={anime.note}
            />
            <Fans fans={fansOf(anime.to, anime.title)} />
            <DetailsButton
              title={anime.title}
              onAsk={(e) => askAbout(e, anime)}
            />
          </div>
        ))}
        {!data &&
          !error &&
          Array.from({ length: 6 }, (_, i) => <EpisodeCardSkeleton key={i} />)}
      </div>
      {details}
    </div>
  );
}
