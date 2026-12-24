import { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { MangaActiveIcon, MoreIcon } from '../ui/icons';
import { Going } from '../../lib/continue';
import { ago } from '../../lib/text';

const RADIUS = 21;
const AROUND = 2 * Math.PI * RADIUS;

/** How much of the chapter is read */
function Ring({ share, position }: { share: number; position: string }) {
  const percent = Math.round(share * 100);
  return (
    <span
      role="img"
      aria-label={`${percent}% read`}
      title={`Page ${position}`}
      className="flex h-12 w-12 items-center justify-center rounded-full bg-black/80"
    >
      <svg
        aria-hidden
        viewBox="0 0 48 48"
        className="absolute h-12 w-12 -rotate-90"
        fill="none"
        strokeWidth={4}
      >
        <circle cx={24} cy={24} r={RADIUS} className="stroke-ink/25" />
        <circle
          cx={24}
          cy={24}
          r={RADIUS}
          strokeDasharray={AROUND}
          strokeDashoffset={AROUND * (1 - share)}
          strokeLinecap="round"
          className="ring-in stroke-ink"
        />
      </svg>
      <span aria-hidden className="text-[11px] font-semibold tabular-nums">
        {percent}%
      </span>
    </span>
  );
}

/** The cover goes back to the page it was left on, the title to the series */
export default function ReadingCard({
  item,
  menuOpen,
  onMenu,
}: {
  item: Going;
  menuOpen: boolean;
  onMenu: (e: MouseEvent, item: Going) => void;
}) {
  return (
    <article className="group" onContextMenu={(e) => onMenu(e, item)}>
      <div className="relative">
        <Link
          to={item.to}
          state={item.opening}
          aria-label={`Continue ${item.title}, ${item.label}`}
          className="peer block rounded-lg"
        >
          <Cover
            src={item.coverURL}
            title={item.title}
            eager
            className="aspect-[2/3] w-full !rounded-lg [&>img]:group-hover:scale-105"
          />
          <span
            aria-hidden
            className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40 opacity-0 transition-opacity duration-200 ease-out group-hover:opacity-100"
          >
            <span className="flex h-14 w-14 scale-90 items-center justify-center rounded-full bg-ink text-paper transition-transform duration-200 ease-out group-hover:scale-100 motion-reduce:transform-none">
              <MangaActiveIcon className="h-6 w-6" />
            </span>
          </span>
          <span className="absolute bottom-2 end-2">
            {item.position ? (
              <Ring share={item.share} position={item.position} />
            ) : (
              <span className="block rounded-md bg-ink px-2 py-1 text-[13px] font-semibold leading-5 text-paper">
                Up next
              </span>
            )}
          </span>
        </Link>
        <button
          type="button"
          data-menu
          aria-label={`More for ${item.title}`}
          aria-haspopup="menu"
          onClick={(e) => onMenu(e, item)}
          className={`absolute end-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 transition-opacity duration-150 hover:bg-black focus-visible:opacity-100 group-hover:opacity-100 peer-focus-visible:opacity-100 ${menuOpen ? '' : 'opacity-0'}`}
        >
          <MoreIcon aria-hidden className="h-5 w-5" />
        </button>
      </div>
      <p className="mt-3 flex justify-between gap-3 text-sm leading-5 text-muted">
        <bdi className="truncate">{item.label}</bdi>
        <span className="shrink-0">{ago(item.updatedAt)}</span>
      </p>
      <h3 className="mt-1 font-semibold leading-6">
        <Link
          to={item.about}
          className="line-clamp-2 rounded-sm underline-offset-4 hover:underline"
        >
          <bdi>{item.title}</bdi>
        </Link>
      </h3>
    </article>
  );
}
