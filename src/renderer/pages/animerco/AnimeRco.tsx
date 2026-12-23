import PinnedAnimes from '../../components/animerco/PinnedAnimes';
import LatestEpisodes from '../../components/animerco/LatestEpisodes';

export default function AnimeRco() {
  return (
    <div className="container p-6">
      <h1 className="text-2xl font-bold mb-4 text-white text-left font-cairo pl-[40px]">
        Featured anime
      </h1>
      <PinnedAnimes />
      <h1 className="text-2xl font-bold mb-4 text-white text-left font-cairo pl-[40px]">
        Latest episodes
      </h1>
      <LatestEpisodes />
    </div>
  );
}
