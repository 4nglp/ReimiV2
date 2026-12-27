import { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { MoreIcon } from '../ui/icons';
import { Going, stateOf, withNewest } from '../../lib/continue';
import { ago } from '../../lib/text';
import { Opening } from '../../types';

const RADIUS = 21;
const AROUND = 2 * Math.PI * RADIUS;

/** How much of the chapter or episode is done */
function Ring({ share, position }: { share: number; position: string }) {
  const percent = Math.round(share * 100);
  return (
    <span
      role="img"
      aria-label={`${percent}% done`}
      title={position}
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

/** A ring while in the middle of one, words in between */
function Badge({ item }: { item: Going }) {
  if (item.position)
    return <Ring share={item.share} position={item.position} />;
  return (
    <span className="block rounded-md bg-ink px-2 py-1 text-[13px] font-semibold leading-5 text-paper">
      {stateOf(item)}
    </span>
  );
}

/** A cover with how far it is, for the Continue rows and the library */
export function ProgressCard({
  title,
  coverURL,
  to,
  opening,
  toLabel,
  about,
  going,
  fresh = 0,
  children = null,
  menuOpen = false,
  asks = false,
  onMenu,
}: {
  title: string;
  coverURL: string;
  /** Where the cover goes, and the title */
  to: string;
  opening?: Opening;
  toLabel: string;
  about: string;
  going?: Going;
  /** How many came out since it was opened */
  fresh?: number;
  /** Over the bottom of the cover while the pointer is on it */
  children?: ReactNode;
  menuOpen?: boolean;
  /** `onMenu` opens a window rather than a menu */
  asks?: boolean;
  onMenu: (e: MouseEvent) => void;
}) {
  return (
    <article className="group" onContextMenu={onMenu}>
      <div className="relative overflow-hidden rounded-lg">
        <Link
          to={to}
          state={opening}
          aria-label={toLabel}
          className="peer block rounded-lg -outline-offset-2"
        >
          <Cover
            src={coverURL}
            title={title}
            className="aspect-[2/3] w-full !rounded-lg [&>img]:group-hover:scale-105"
          />
          <span
            aria-hidden
            className="absolute inset-0 bg-black/30 opacity-0 transition-opacity duration-200 ease-out group-hover:opacity-100"
          />
          {fresh > 0 && (
            <span className="absolute start-2 top-2 rounded-md bg-ink px-2 py-1 text-[13px] font-semibold leading-5 text-paper">
              {fresh > 1 ? `${fresh} new` : 'New'}
            </span>
          )}
          {going && (
            <span
              className={`absolute bottom-2 end-2 transition-opacity duration-150 ${children ? 'group-focus-within:opacity-0 group-hover:opacity-0' : ''}`}
            >
              <Badge item={going} />
            </span>
          )}
        </Link>
        {children && (
          <div className="motion-move pointer-events-none absolute inset-x-0 bottom-0 translate-y-3 bg-gradient-to-t from-black/90 to-transparent p-2 pt-14 opacity-0 transition-[transform,opacity] duration-200 ease-out group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 [&>a]:group-focus-within:pointer-events-auto [&>a]:group-hover:pointer-events-auto">
            {children}
          </div>
        )}
        <button
          type="button"
          data-menu={asks ? undefined : true}
          aria-label={`${asks ? 'About' : 'More for'} ${title}`}
          aria-haspopup={asks ? 'dialog' : 'menu'}
          aria-expanded={asks ? undefined : menuOpen}
          title={asks ? 'Details' : undefined}
          onClick={onMenu}
          className={`absolute end-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 transition-[opacity,color,background-color,transform] duration-150 hover:bg-ink hover:text-paper active:scale-95 focus-visible:opacity-100 group-hover:opacity-100 peer-focus-visible:opacity-100 ${menuOpen ? '' : 'opacity-0'}`}
        >
          <MoreIcon aria-hidden className="h-5 w-5" />
        </button>
      </div>
      <p className="mt-3 flex justify-between gap-3 text-sm leading-5 text-muted">
        <bdi className="truncate">
          {going ? withNewest(going) : 'Not started'}
        </bdi>
        {going && <span className="shrink-0">{ago(going.updatedAt)}</span>}
      </p>
      <h3 className="mt-1 font-semibold leading-6">
        <Link
          to={about}
          title={title}
          className="line-clamp-2 rounded-sm text-ink/80 transition-colors duration-200 group-hover:text-ink focus-visible:text-ink"
        >
          <bdi>{title}</bdi>
        </Link>
      </h3>
    </article>
  );
}

/** The cover goes back to where it was left, the title to the series */
export default function GoingCard({
  item,
  onAsk,
}: {
  item: Going;
  onAsk: (e: MouseEvent) => void;
}) {
  return (
    <ProgressCard
      title={item.title}
      coverURL={item.coverURL}
      to={item.to}
      opening={item.opening}
      toLabel={`Continue ${item.title}, ${item.label}`}
      about={item.about}
      going={item}
      asks
      onMenu={onAsk}
    />
  );
}
