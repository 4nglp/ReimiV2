import { MouseEvent, ReactNode, useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { newCategory, routeOf } from './categories/dialogs';
import useCategoryMenu from './categories/useCategoryMenu';
import useDrop from './categories/useDrop';
import useSort, { useCategoryNames, useSlide } from './categories/useSort';
import Cover from './ui/Cover';
import Menu from './ui/Menu';
import { AddIcon, MoreIcon } from './ui/icons';
import { hideProgress, inProgress, library, progress } from '../lib/store';
import { readNext } from '../lib/continue';
import { isIn } from '../lib/categories';
import { chapterLabel } from '../lib/text';
import { mangaSources } from '../sources/manga';

const MAX_RECENT = 4;

/** The language a source is translated into */
const ARABIC = (
  <abbr title="Arabic" className="no-underline">
    AR
  </abbr>
);

function Item({
  to,
  children,
  note,
  end,
}: {
  to: string;
  children: ReactNode;
  /** Said quietly at the end of the row */
  note?: ReactNode;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      // What is around it may be dragged instead.
      draggable={false}
      end={end}
      className={({ isActive }) =>
        `flex h-9 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium -outline-offset-2 transition-colors duration-150 ${
          isActive
            ? 'bg-line/80 text-ink'
            : 'text-muted hover:bg-surface hover:text-ink'
        }`
      }
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {!!note && (
        <span className="text-xs font-normal tabular-nums text-muted">
          {note}
        </span>
      )}
    </NavLink>
  );
}

/** Can be dragged into order, and takes titles that are dropped on it */
function CategoryItem({
  name,
  count,
  isNew,
  onMenu,
}: {
  name: string;
  count: number;
  isNew: boolean;
  onMenu: (e: MouseEvent, name: string) => void;
}) {
  const { takes, over, dropProps } = useDrop(name);
  const { moving, sortProps } = useSort(name, 'y');
  return (
    <div
      className={`shrink-0 rounded-lg transition-[box-shadow,opacity] duration-150 ${moving ? 'opacity-35' : ''} ${isNew ? 'row-in' : ''} ${over ? 'bg-ink/10 ring-2 ring-ink' : ''} ${takes && !over ? 'ring-1 ring-ink/30' : ''}`}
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
      <Item to={routeOf(name)} note={count}>
        <bdi>{name}</bdi>
      </Item>
    </div>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section aria-label={title} className="mt-6 flex flex-col gap-0.5">
      <div className="flex h-8 items-center justify-between pe-1 ps-3">
        <h2 className="text-[13px] font-medium text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const placeOf = (page: number, total: number) => {
  if (!total) return 'Up next';
  return page < total ? `${page} / ${total}` : 'Caught up';
};

/** The last few series read, one click from the page they were left on */
function Recent() {
  const navigate = useNavigate();
  const items = inProgress(progress.use()).slice(0, MAX_RECENT);
  const [menu, setMenu] = useState<{
    key: string;
    at: { x: number; y: number };
  } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  if (items.length === 0) return null;

  const openMenu = (e: MouseEvent, key: string) => {
    e.preventDefault();
    const box = (e.target as HTMLElement)
      .closest('[data-menu]')
      ?.getBoundingClientRect();
    setMenu({
      key,
      at: box
        ? { x: box.left, y: box.bottom + 8 }
        : { x: e.clientX, y: e.clientY },
    });
  };

  return (
    <Section title="Continue reading">
      {items.map(([key, item]) => {
        const slash = key.indexOf('/');
        const manga = encodeURIComponent(key.slice(slash + 1));
        const { page, total, ...going } = readNext(item);
        const chapter = encodeURIComponent(going.chapterPath);
        const open = menu?.key === key;
        return (
          <div
            key={key}
            className="group relative shrink-0"
            onContextMenu={(e) => openMenu(e, key)}
          >
            <Link
              to={`/${key.slice(0, slash)}/read/${manga}/${chapter}`}
              title={item.title}
              className={`flex h-14 items-center gap-3 rounded-lg px-3 -outline-offset-2 transition-colors duration-150 group-hover:bg-surface ${open ? 'bg-surface' : ''}`}
            >
              <Cover
                src={item.posterURL}
                title={item.title}
                eager
                className="h-11 w-[30px] shrink-0 !rounded"
              />
              <span className="min-w-0 flex-1">
                <bdi className="block truncate text-sm font-medium">
                  {item.title}
                </bdi>
                <span className="flex justify-between gap-2 text-xs text-muted">
                  <bdi className="truncate">
                    {chapterLabel(going.chapterTitle)}
                  </bdi>
                  {/* Gives its place to the menu button */}
                  <span
                    className={`shrink-0 tabular-nums group-focus-within:opacity-0 group-hover:opacity-0 ${open ? 'opacity-0' : ''}`}
                  >
                    {placeOf(page, total)}
                  </span>
                </span>
              </span>
            </Link>
            <button
              type="button"
              data-menu
              aria-label={`More for ${item.title}`}
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={(e) => openMenu(e, key)}
              className={`absolute bottom-1.5 end-2 flex h-6 w-6 items-center justify-center rounded text-muted transition-colors hover:bg-line hover:text-ink focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 ${open ? '' : 'opacity-0'}`}
            >
              <MoreIcon aria-hidden className="h-[18px] w-[18px]" />
            </button>
          </div>
        );
      })}
      {menu &&
        // The sidebar's fade would cut it off.
        createPortal(
          <Menu
            at={menu.at}
            title={items.find(([key]) => key === menu.key)?.[1].title}
            onClose={closeMenu}
            items={[
              {
                label: 'All chapters',
                onSelect: () => {
                  const slash = menu.key.indexOf('/');
                  navigate(
                    `/${menu.key.slice(0, slash)}/manga/${encodeURIComponent(menu.key.slice(slash + 1))}`,
                  );
                },
              },
              {
                label: 'Remove from history',
                onSelect: () => hideProgress(menu.key),
              },
            ]}
          />,
          document.body,
        )}
    </Section>
  );
}

export default function SideBar() {
  const series = library.use();
  const names = useCategoryNames();
  const list = useRef<HTMLDivElement>(null);
  useSlide(list, names);
  // Only one that was just made animates in.
  const [known] = useState(() => new Set(names));
  const { openMenu, menu } = useCategoryMenu();

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-e border-line/70 bg-paper">
      <div className="flex h-16 shrink-0 items-center px-6">
        <span className="text-xl font-bold leading-none tracking-[-0.02em]">
          Reimi
        </span>
      </div>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)] [scrollbar-width:none]">
          <Item to="/" end note={series.length}>
            Library
          </Item>

          <Section title="Manga">
            <Item to="/3asq" note={ARABIC}>
              {mangaSources['3asq'].name}
            </Item>
            <Item to="/despair" note={ARABIC}>
              {mangaSources.despair.name}
            </Item>
          </Section>

          <Section title="Anime">
            <Item to="/animerco" note={ARABIC}>
              Animerco
            </Item>
            <Item to="/shahiid" note={ARABIC}>
              Shahiid
            </Item>
          </Section>

          <Section
            title="Categories"
            action={
              <button
                type="button"
                aria-label="New category"
                title="New category"
                onClick={() => newCategory()}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-[color,background-color,transform] duration-150 hover:bg-surface hover:text-ink active:scale-95 motion-reduce:active:scale-100"
              >
                <AddIcon aria-hidden className="h-4 w-4" />
              </button>
            }
          >
            <div ref={list} className="flex flex-col gap-0.5">
              {names.map((name) => (
                <CategoryItem
                  key={name}
                  name={name}
                  count={series.filter((item) => isIn(item, name)).length}
                  isNew={!known.has(name)}
                  onMenu={openMenu}
                />
              ))}
            </div>
            {names.length === 0 && (
              <p className="px-3 text-[13px] leading-5 text-muted">
                Group your library however you like.
              </p>
            )}
          </Section>

          <Recent />
        </div>

        <div className="flex shrink-0 flex-col gap-0.5 px-3 pb-3 pt-2">
          <Item to="/downloads">Downloads</Item>
          <Item to="/settings">Settings</Item>
        </div>
      </nav>
      {/* The sidebar's fade would cut it off. */}
      {menu && createPortal(menu, document.body)}
    </aside>
  );
}
