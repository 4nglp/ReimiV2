import ContinueRow from '../continue/ContinueRow';
import { useReading } from '../../lib/continue';

/** Of one source */
export default function ContinueReading({ source }: { source: string }) {
  const items = useReading().filter(({ key }) => key.startsWith(`${source}/`));
  return <ContinueRow title="Continue reading" items={items} />;
}
