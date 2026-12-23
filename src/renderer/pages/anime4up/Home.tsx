import PinnedAnimesA4U from '../../components/anime4up/PinnedAnimes';
import LatestEpisodesA4U from '../../components/anime4up/LatestEps';

export default function Anime4up() {
  return (
    <div className="px-8 pb-16 pt-2">
      <PinnedAnimesA4U />
      <LatestEpisodesA4U />
    </div>
  );
}
