import { MouseEvent, useRef } from 'react';
import { Link } from 'react-router-dom';
import Fan from './Fan';
import { newCategory, routeOf } from './dialogs';
import useCategoryMenu from './useCategoryMenu';
import useDrop from './useDrop';
import useSort, { useCategoryNames, useSlide } from './useSort';
import Row from '../ui/Row';
import { MoreIcon } from '../ui/icons';
import { isIn } from '../../lib/categories';
import { SeriesItem } from '../../lib/store';
import { countSeries } from '../../lib/text';

const CARD =
  'group/fan relative flex h-[264px] w-full flex-col justify-between overflow-hidden rounded-xl text-start transition-[box-shadow,background-color] duration-200';

function CategoryCard({
  name,
  items,
  menuOpen,
  onMenu,
}: {
  name: string;
  /** Last opened first */
  items: SeriesItem[];
  menuOpen: boolean;
  onMenu: (e: MouseEvent, name: string) => void;
}) {
  const { takes, over, dropProps } = useDrop(name);
  const { moving, sortProps } = useSort(name, 'x');
  return (
    <article
      className={`group relative rounded-xl transition-opacity duration-150 ${moving ? 'opacity-35' : ''}`}
      onContextMenu={(e) => onMenu(e, name)}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...dropProps}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...sortProps}
      onDragOver={(e) => {
        dropProps.onDragOver(e);
        sortProps.onDragOver(e);
      }}
    >
      <Link
        to={routeOf(name)}
        draggable={false}
        className={`${CARD} bg-surface hover:bg-[rgb(32_32_32)] ${over ? 'ring-2 ring-ink' : ''} ${takes && !over ? 'ring-1 ring-ink/40' : ''}`}
      >
        <span className="relative block w-full pt-6">
          <Fan items={items} className="h-[158px]" />
        </span>
        <span className="relative block px-4 pb-3.5">
          <bdi className="block truncate text-lg font-bold leading-6">
            {over ? `Add to ${name}` : name}
          </bdi>
          <span className="text-sm text-muted">
            {items.length ? countSeries(items.length) : 'Drop covers here'}
          </span>
        </span>
      </Link>
      <button
        type="button"
        data-menu
        aria-label={`More for ${name}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={(e) => onMenu(e, name)}
        className="absolute end-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 opacity-0 transition-[opacity,color,background-color,transform] duration-150 hover:bg-ink hover:text-paper focus-visible:opacity-100 active:scale-95 group-hover:opacity-100"
      >
        <MoreIcon aria-hidden className="h-5 w-5" />
      </button>
    </article>
  );
}

/** Every category as a card, to drag into order or drop titles on */
export default function Showcase({ series }: { series: SeriesItem[] }) {
  const names = useCategoryNames();
  const list = useRef<HTMLDivElement>(null);
  useSlide(list, names);
  const { openMenu, openName, menu } = useCategoryMenu();
  return (
    <div ref={list}>
      <Row title="Categories" wide>
        {[
          ...names.map((name) => (
            <li key={name}>
              <CategoryCard
                name={name}
                items={series.filter((item) => isIn(item, name))}
                menuOpen={openName === name}
                onMenu={openMenu}
              />
            </li>
          )),
          <li key=" new">
            <button
              type="button"
              onClick={() => newCategory()}
              className={`${CARD} border border-dashed border-ink/20 hover:border-ink/50 hover:bg-surface`}
            >
              <span className="m-auto block px-4 text-center">
                <span className="block text-lg font-bold leading-6">
                  New category
                </span>
                <span className="text-sm text-muted">
                  Group titles however you like
                </span>
              </span>
            </button>
          </li>,
        ]}
      </Row>
      {menu}
    </div>
  );
}
