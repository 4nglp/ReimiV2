import { Link } from 'react-router-dom';
import Cover from './ui/Cover';

export const continueGrid =
  'grid grid-cols-[repeat(auto-fill,minmax(288px,1fr))] gap-4';

/** A series half read: how far it got and a way back in */
export default function ContinueCard({
  to,
  title,
  posterURL,
  label,
  position,
  share,
}: {
  to: string;
  title: string;
  posterURL: string;
  /** "Chapter 12" */
  label: string;
  /** "4 / 20" */
  position: string;
  /** How much is done, from 0 to 1 */
  share: number;
}) {
  return (
    <div className="group relative">
      <Link
        to={to}
        className="flex h-[136px] overflow-hidden rounded-lg bg-surface transition-colors duration-200 group-hover:bg-line"
      >
        <Cover
          src={posterURL}
          title={title}
          eager
          className="h-full w-24 !rounded-none [&>img]:group-hover:scale-105"
        />
        <span className="flex min-w-0 flex-1 flex-col px-3.5 pb-3.5 pt-3">
          <bdi className="line-clamp-3 font-semibold leading-[22px]">
            {title}
          </bdi>
          <span className="mt-auto flex justify-between gap-3 text-sm leading-5">
            <bdi className="truncate font-medium">{label}</bdi>
            <span className="shrink-0 tabular-nums text-muted">{position}</span>
          </span>
          {/* Clear of the cover, which can be as white as the bar */}
          <span
            aria-hidden
            className="mt-2 block h-1 shrink-0 overflow-hidden rounded-full bg-control/50"
          >
            <span
              className="block h-full rounded-full bg-ink"
              style={{ width: `${share * 100}%` }}
            />
          </span>
        </span>
      </Link>
    </div>
  );
}
