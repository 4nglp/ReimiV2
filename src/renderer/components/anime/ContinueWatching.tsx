import ContinueRow from '../continue/ContinueRow';
import { useWatching } from '../../lib/continue';
import { AnimeSource } from '../../sources/anime';

/** Anime left in the middle, or with an episode after the last one watched */
export default function ContinueWatching({ source }: { source: AnimeSource }) {
  const items = useWatching().filter(({ about }) =>
    about.startsWith(`/${source}/`),
  );
  return <ContinueRow title="Continue watching" items={items} />;
}
