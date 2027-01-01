import { safeDecode } from '../../lib/text';
import { tips } from '../../lib/tips';

/** What friends wrote when they recommended this title */
export default function TipNotes({
  path,
  className = '',
}: {
  path: string;
  className?: string;
}) {
  const wanted = safeDecode(path);
  const all = tips
    .use()
    .filter((tip) => tip.note && safeDecode(tip.path) === wanted);
  if (!all.length) return null;
  return (
    <ul
      aria-label="What friends say about it"
      className={`max-w-[60ch] space-y-3 ${className}`}
    >
      {all.map(({ id, name, note }) => (
        <li key={id} className="text-[15px] leading-6">
          <span className="block text-sm text-muted">
            <bdi>{name}</bdi> recommends it
          </span>
          <bdi className="block [overflow-wrap:anywhere]">{note}</bdi>
        </li>
      ))}
    </ul>
  );
}
