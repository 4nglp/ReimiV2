import {
  FocusEvent,
  MouseEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';
import Books from './Books';
import { newCategory, routeOf } from './dialogs';
import useCategoryMenu from './useCategoryMenu';
import useDrop from './useDrop';
import useSort, { useCategoryNames } from './useSort';
import Cover from '../ui/Cover';
import { MoreIcon } from '../ui/icons';
import { useArt } from '../../lib/art';
import { isIn } from '../../lib/categories';
import { useCovers } from '../../lib/continue';
import { Shelf, fitShelf, placeOf } from '../../lib/shelf';
import createSignal from '../../lib/signal';
import { SeriesItem, banners, categories } from '../../lib/store';
import { countSeries } from '../../lib/text';

const HEIGHT = 430;
/** A pointer that only passes over a spine doesn't open it */
const HOVER = 70;
/** Around what is on the open one, on each side */
const PADDING = 20;
/** From here on the name fits on a spine without being turned */
const UPRIGHT = 130;

const MOVE =
  'duration-[420ms] ease-out motion-reduce:transition-none motion-reduce:duration-0';

/** The one that is open, still so when coming back to the library */
const opened = createSignal('');

function Category({
  name,
  items,
  pictures,
  shelf,
  x,
  isOpen,
  onOpen,
  menuOpen,
  onMenu,
}: {
  name: string;
  /** Last opened first */
  items: SeriesItem[];
  /** Wide ones, best first */
  pictures: string[];
  shelf: Shelf;
  x: number;
  isOpen: boolean;
  onOpen: (name: string) => void;
  menuOpen: boolean;
  onMenu: (e: MouseEvent, name: string) => void;
}) {
  const coverOf = useCovers();
  const { takes, over, dropProps } = useDrop(name);
  const { moving, sortProps } = useSort(name, 'x');
  const hover = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(hover.current), []);

  // A cover held over a spine opens it too.
  useEffect(() => {
    if (!over) return undefined;
    const timer = setTimeout(() => onOpen(name), HOVER * 3);
    return () => clearTimeout(timer);
  }, [over, name, onOpen]);

  const front = items[0] && coverOf(items[0]);
  const upright = shelf.spine >= UPRIGHT;
  const label = over ? `Add to ${name}` : name;
  const count = items.length ? countSeries(items.length) : 'Drop covers here';
  const shown = `transition-[opacity,visibility] ${isOpen ? 'delay-100' : 'invisible opacity-0'} ${MOVE}`;

  return (
    <li
      className={`group absolute left-0 top-0 h-full overflow-hidden rounded-xl bg-surface transition-[transform,width] [contain:strict] ${MOVE}`}
      style={{
        width: isOpen ? shelf.open : shelf.spine,
        transform: `translateX(${x}px)`,
      }}
      onMouseEnter={() => {
        clearTimeout(hover.current);
        hover.current = setTimeout(() => onOpen(name), HOVER);
      }}
      onMouseLeave={() => clearTimeout(hover.current)}
      // A click focuses too, but it goes to the category's page.
      onFocus={(e: FocusEvent) => {
        if (e.target.matches(':focus-visible')) onOpen(name);
      }}
      onContextMenu={(e) => onMenu(e, name)}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...dropProps}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...sortProps}
      onDragStart={(e) => {
        clearTimeout(hover.current);
        sortProps.onDragStart(e);
      }}
      onDragOver={(e) => {
        dropProps.onDragOver(e);
        sortProps.onDragOver(e);
      }}
    >
      <div
        className={`h-full transition-opacity duration-150 ${moving ? 'opacity-35' : ''}`}
      >
        {/* Both are always as wide as they get, so nothing in here is laid
            out again while it opens. */}
        {front && (
          <>
            <Cover
              src={front}
              title=""
              eager
              className={`!absolute inset-y-0 left-1/2 aspect-[2/3] -translate-x-1/2 !rounded-none transition-opacity after:hidden ${isOpen ? 'opacity-0' : ''} ${MOVE}`}
            />
            <div
              className={`absolute inset-y-0 left-1/2 -translate-x-1/2 transition-opacity ${isOpen ? '' : 'opacity-0'} ${MOVE}`}
              style={{ width: shelf.open }}
            >
              <Cover
                src={[...pictures, front].join('#')}
                title=""
                eager
                className="h-full w-full !rounded-none after:hidden [&>img]:object-[50%_25%]"
              />
            </div>
          </>
        )}
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent"
        />

        <Link
          to={routeOf(name)}
          draggable={false}
          aria-label={`${name}, ${count}`}
          className="absolute inset-0 rounded-xl -outline-offset-4"
        />

        {/* On the spine */}
        <div
          aria-hidden
          className={`pointer-events-none absolute bottom-0 left-0 transition-opacity ${isOpen ? 'opacity-0' : 'delay-100'} ${MOVE}`}
          style={{ width: shelf.spine }}
        >
          {upright ? (
            <div className="px-4 pb-4">
              <bdi className="line-clamp-2 break-words text-lg font-bold leading-6">
                {label}
              </bdi>
              <span className="block truncate text-sm text-ink/75">
                {count}
              </span>
            </div>
          ) : (
            <div className="flex justify-center pb-4">
              <bdi className="max-h-[370px] rotate-180 truncate text-lg font-bold leading-7 [writing-mode:vertical-rl]">
                {label}
              </bdi>
            </div>
          )}
        </div>

        {/* Clicks go through to the link, except on the covers */}
        <div
          className={`pointer-events-none absolute bottom-0 left-0 ${shown}`}
          style={{ width: shelf.open, padding: PADDING }}
        >
          <bdi className="block truncate pb-1 text-4xl font-bold leading-tight tracking-[-0.02em]">
            {label}
          </bdi>
          {items.length > 0 ? (
            <Books
              items={items}
              count={count}
              width={shelf.open - PADDING * 2}
              active={isOpen}
            />
          ) : (
            <span className="text-ink/70">{count}</span>
          )}
        </div>

        <button
          type="button"
          data-menu
          aria-label={`More for ${name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => onMenu(e, name)}
          className={`absolute end-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 hover:bg-ink hover:text-paper active:scale-95 ${shown}`}
        >
          <MoreIcon aria-hidden className="h-5 w-5" />
        </button>
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-0 rounded-xl ring-inset ring-ink ${over ? 'ring-2' : ''} ${takes && !over ? 'ring-1 ring-ink/50' : ''}`}
        />
      </div>
    </li>
  );
}

/**
 * The categories as books on a shelf: one is open and shows its titles, the
 * others are spines. Pointing at one opens it. They can be dragged into order,
 * and titles dropped on them.
 */
export default function Showcase({ series }: { series: SeriesItem[] }) {
  const names = useCategoryNames();
  // Their order on the page stays the same while one is dragged, as an element
  // that is put somewhere else doesn't glide there.
  const saved = categories.use();
  const chosen = banners.use();
  const { openMenu, openName, menu } = useCategoryMenu();
  const open = opened.use();
  const at = Math.max(0, names.indexOf(open));

  const empty = saved.length === 0;
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return undefined;
    const measure = () => setWidth(el.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [empty]);

  const inside = Object.fromEntries(
    saved.map((name) => [name, series.filter((item) => isIn(item, name))]),
  );
  // Only of the title each one stands for; they are kept for a week.
  const { pictures } = useArt(
    saved.flatMap((name) => inside[name][0] ?? []),
    { atOnce: 1 },
  );
  const picturesOf = (name: string) => {
    const pick = chosen[name];
    const mine = inside[name].some(({ path }) => path === pick?.path);
    const found = pictures[inside[name][0]?.path]?.pictures ?? [];
    return pick && mine ? [pick.picture, ...found] : found;
  };
  const shelf = fitShelf(width, HEIGHT, names.length);

  return (
    <section data-tour="categories" aria-label="Categories" className="mb-12">
      <div className="mb-4 flex h-11 items-center justify-between">
        <h2 className="font-heading text-2xl font-semibold">Categories</h2>
        {!empty && (
          <button
            type="button"
            onClick={() => newCategory()}
            className="btn btn-quiet"
          >
            New category
          </button>
        )}
      </div>
      {!empty ? (
        <div
          ref={frame}
          className="overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
        >
          <ul
            className="relative"
            style={{ height: HEIGHT, width: shelf.total }}
          >
            {width > 0 &&
              saved.map((name) => {
                const index = names.indexOf(name);
                return (
                  <Category
                    key={name}
                    name={name}
                    items={inside[name]}
                    pictures={picturesOf(name)}
                    shelf={shelf}
                    x={placeOf(shelf, index, at)}
                    isOpen={index === at}
                    onOpen={opened.set}
                    menuOpen={openName === name}
                    onMenu={openMenu}
                  />
                );
              })}
          </ul>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => newCategory()}
          className="flex h-40 w-full flex-col items-center justify-center rounded-xl border border-dashed border-ink/20 transition-colors duration-200 hover:border-ink/50 hover:bg-surface"
        >
          <span className="text-lg font-bold leading-6">New category</span>
          <span className="mt-1 text-sm text-muted">
            Group titles however you like
          </span>
        </button>
      )}
      {menu}
    </section>
  );
}
