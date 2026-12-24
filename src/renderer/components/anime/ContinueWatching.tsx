import ContinueRow from '../continue/ContinueRow';
import { useWatching } from '../../lib/continue';

/** Anime left in the middle, or with an episode after the last one watched */
export default function ContinueWatching() {
  return <ContinueRow title="Continue watching" items={useWatching()} />;
}
