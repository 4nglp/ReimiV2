import { useState } from 'react';
import { Link } from 'react-router-dom';
import Position from './Position';
import useContinueMenu from './useContinueMenu';
import Books, { Cause, useFit, widthOf } from '../Books';
import Cover from '../ui/Cover';
import { MangaActiveIcon, MoreIcon, PlayIcon } from '../ui/icons';
import { useGoing } from '../../lib/continue';

const MAX_ITEMS = 10;
const SIZE = { height: 312, open: 208, maxSpine: 72 };

/**
 * Everything left in the middle, manga and anime, as books on one shelf. The
 * last thing opened faces out first, and the banner takes on the colors of
 * whichever does. It never rolls by itself: this is where you left off.
 */
export default function Continue() {
  const items = useGoing().slice(0, MAX_ITEMS);
  const fit = useFit(items.length, SIZE);
  const [{ open, cause }, setState] = useState<{ open: number; cause: Cause }>({
    open: 0,
    cause: 'pointer',
  });
  const { openMenu, menu } = useContinueMenu();
  if (items.length === 0) return null;

  const shown = items.slice(0, fit.count);
  const index = Math.min(open, shown.length - 1);
  const item = shown[index];
  const manga = item.kind === 'manga';
  const Act = manga ? MangaActiveIcon : PlayIcon;

  return (
    <section aria-label="Continue" className="mb-14">
      <h2 className="mb-4 font-heading text-2xl font-semibold">Continue</h2>
      <div
        className="relative grid gap-10 overflow-hidden rounded-xl bg-surface p-7"
        style={{
          gridTemplateColumns: `minmax(260px, 1fr) minmax(0, min(58%, ${widthOf(items.length, SIZE)}px))`,
        }}
      >
        <div aria-hidden className="absolute inset-0">
          {shown.map(({ key, coverURL }, i) => (
            // Blurred small and then enlarged, which is far less work
            <span
              key={key}
              className={`absolute left-0 top-0 h-[10%] w-[10%] origin-top-left scale-[10] overflow-hidden transition-opacity ease-out ${cause === 'key' ? '' : 'duration-700'} ${i === index ? 'opacity-50' : 'opacity-0'}`}
            >
              <Cover
                src={coverURL}
                title=""
                eager
                className="h-full w-full scale-150 !rounded-none blur-[6px] after:hidden"
              />
            </span>
          ))}
          <span className="absolute inset-0 bg-gradient-to-r from-black/65 to-black/20" />
        </div>

        <div
          key={item.key}
          className={`relative flex min-w-0 flex-col ${cause === 'key' ? '' : 'turn'}`}
        >
          <h3
            className={`line-clamp-3 font-bold leading-[1.15] tracking-[-0.02em] [overflow-wrap:anywhere] ${item.title.length > 28 ? 'text-3xl' : 'text-4xl'}`}
          >
            <bdi>{item.title}</bdi>
          </h3>
          <p className="mt-2 truncate text-lg text-ink/75">
            <bdi>{item.label}</bdi>
            {item.name && (
              <>
                {' - '}
                <bdi>{item.name}</bdi>
              </>
            )}
          </p>
          <div className="mt-auto pt-6">
            <Position item={item} />
          </div>
          <div className="mt-5 flex items-center gap-3">
            <Link to={item.to} state={item.opening} className="btn btn-primary">
              <Act aria-hidden className="h-5 w-5" />
              {item.position ? 'Continue' : 'Start'}{' '}
              {manga ? 'reading' : 'watching'}
            </Link>
            <button
              type="button"
              data-menu
              aria-label={`More for ${item.title}`}
              aria-haspopup="menu"
              onClick={(e) => openMenu(e, item)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-ink/15"
            >
              <MoreIcon aria-hidden className="h-6 w-6" />
            </button>
          </div>
        </div>

        <div className="relative min-w-0">
          <Books
            books={shown.map(({ to, opening, title, coverURL }) => ({
              to,
              state: opening,
              title,
              posterURL: coverURL,
            }))}
            fit={fit}
            index={index}
            cause={cause}
            onOpen={(next, by) => setState({ open: next, cause: by })}
            onMenu={(e, i) => openMenu(e, shown[i])}
            overlay={
              <span className="flex h-14 w-14 scale-90 items-center justify-center rounded-full bg-ink text-paper transition-transform duration-200 ease-out group-hover/book:scale-100 motion-reduce:transform-none">
                <Act className="h-6 w-6" />
              </span>
            }
          />
        </div>
      </div>
      {menu}
    </section>
  );
}
