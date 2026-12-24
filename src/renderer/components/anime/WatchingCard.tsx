import { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { MoreIcon } from '../ui/icons';
import { Going, withNewest } from '../../lib/continue';
import { ago } from '../../lib/text';

/** The picture goes back to where it was left, the title to the anime */
export default function WatchingCard({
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
          className="peer relative block overflow-hidden rounded-lg"
        >
          <Cover
            src={item.opening.pictureURL || item.coverURL}
            title={item.title}
            eager
            className="aspect-video w-full !rounded-lg [&>img]:group-hover:scale-105"
          />
          <span className="absolute inset-x-0 bottom-0 block bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3.5 pb-3.5 pt-14">
            <span className="flex items-baseline justify-between gap-3">
              <bdi className="truncate font-semibold">{withNewest(item)}</bdi>
              <span className="shrink-0 text-sm tabular-nums text-ink/85">
                {item.position || 'Up next'}
              </span>
            </span>
            <span
              aria-hidden
              className="mt-2 flex h-1.5 items-center overflow-hidden"
            >
              <span className="motion-move block h-1 w-full overflow-hidden rounded-full bg-ink/30 transition-[height] duration-200 ease-out group-hover:h-1.5">
                <span
                  className="block h-full overflow-hidden rounded-full"
                  style={{ width: `${item.share * 100}%` }}
                >
                  <span className="line-in block h-full rounded-full bg-ink" />
                </span>
              </span>
            </span>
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
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 font-semibold leading-6">
          <Link
            to={item.about}
            className="line-clamp-1 rounded-sm underline-offset-4 hover:underline"
          >
            <bdi>{item.title}</bdi>
          </Link>
        </h3>
        <span className="shrink-0 text-sm text-muted">
          {ago(item.updatedAt)}
        </span>
      </div>
    </article>
  );
}
