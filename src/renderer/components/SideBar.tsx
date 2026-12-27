import { MouseEvent, ReactNode, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink } from 'react-router-dom';
import { newCategory, routeOf } from './categories/dialogs';
import useCategoryMenu from './categories/useCategoryMenu';
import useDrop from './categories/useDrop';
import useSort, { useCategoryNames, useSlide } from './categories/useSort';
import { OfflineNote } from './Offline';
import ProfileLink from './profile/ProfileLink';
import { AddIcon } from './ui/icons';
import { hasCloud } from '../lib/cloud';
import { useGiven } from '../lib/given';
import { downloadQueue, downloads, favorites, library } from '../lib/store';
import { isIn } from '../lib/categories';
import { useUnread } from '../lib/chat';
import { useNewCount } from '../lib/news';
import { around } from '../lib/presence';
import { online } from '../lib/online';
import { animeSources } from '../sources/anime';
import { mangaSources } from '../sources/manga';

/** The language a source is translated into */
const ARABIC = (
  <abbr title="Arabic" className="no-underline">
    AR
  </abbr>
);

const ENGLISH = (
  <abbr title="English" className="no-underline">
    EN
  </abbr>
);

/** Its subtitles come in up to about 15 languages */
const MULTI = (
  <abbr title="Several languages" className="no-underline">
    Multi
  </abbr>
);

function Item({
  to,
  children,
  note,
  end,
  recommended = false,
}: {
  to: string;
  children: ReactNode;
  /** Said quietly at the end of the row */
  note?: ReactNode;
  end?: boolean;
  /** The one to begin with, of its kind */
  recommended?: boolean;
}) {
  return (
    <NavLink
      to={to}
      // What is around it may be dragged instead.
      draggable={false}
      end={end}
      className={({ isActive }) =>
        `flex h-9 shrink-0 [@media(max-height:900px)]:h-8 items-center gap-3 rounded-lg px-3 text-sm font-medium -outline-offset-2 transition-colors duration-150 ${
          isActive
            ? 'bg-line/80 text-ink'
            : `${recommended ? 'text-ink' : 'text-muted'} hover:bg-surface hover:text-ink`
        }`
      }
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {recommended && (
        <span className="-mx-1 rounded-md bg-ink/10 px-1.5 pt-px text-[11px] leading-[17px] text-ink">
          Top pick
        </span>
      )}
      {!!note && (
        <span
          className={`text-xs font-normal tabular-nums text-muted ${recommended ? 'min-w-7 text-end' : ''}`}
        >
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
    <section
      aria-label={title}
      className="mt-6 flex flex-col gap-0.5 [@media(max-height:900px)]:mt-3"
    >
      <div className="flex h-8 items-center justify-between pe-1 ps-3">
        <h2 className="text-[13px] font-medium text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function SideBar() {
  const series = library.use();
  const { titles: hearts } = useGiven();
  const loved = favorites.use().length + hearts.length;
  const names = useCategoryNames();
  const list = useRef<HTMLDivElement>(null);
  useSlide(list, names);
  // Only one that was just made animates in.
  const [known] = useState(() => new Set(names));
  const { openMenu, menu } = useCategoryMenu();
  const waiting = downloadQueue.use().filter(({ error }) => !error).length;

  const isOnline = online.use();
  const here = around.use().size;
  const fresh = useNewCount();
  const unread = useUnread();
  const peopleNote = fresh ? `${fresh} new` : here > 0 && `${here} online`;
  const saved = Object.values(downloads.use()).length;
  let note: ReactNode = isOnline ? undefined : saved;
  if (waiting && isOnline) note = `${waiting} left`;
  // Without a connection it is what there is to open.
  const toDownloads = (
    <Item to="/downloads" note={note}>
      Downloads
    </Item>
  );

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
          <Item to="/favorites" note={loved || undefined}>
            Favorites
          </Item>
          {hasCloud && isOnline && (
            <Item to="/people" note={peopleNote}>
              People
            </Item>
          )}
          {hasCloud && isOnline && (
            <Item to="/chat" note={unread > 0 && `${unread} new`}>
              Chat
            </Item>
          )}
          {!isOnline && toDownloads}

          {isOnline ? (
            <>
              <Section title="Anime">
                <Item to="/anizone" note={MULTI} recommended>
                  {animeSources.anizone}
                </Item>
                <Item to="/shahiid" note={ARABIC}>
                  Shahiid
                </Item>
                <Item to="/animerco" note={ARABIC}>
                  Animerco
                </Item>
              </Section>

              <Section title="Manga">
                <Item to="/atsumaru" note={ENGLISH} recommended>
                  {mangaSources.atsumaru.name}
                </Item>
                <Item to="/despair" note={ARABIC}>
                  {mangaSources.despair.name}
                </Item>
                <Item to="/3asq" note={ARABIC}>
                  {mangaSources['3asq'].name}
                </Item>
              </Section>

              <Section title="Novels">
                <Item to="/despair-novels" note={ARABIC}>
                  Despair
                </Item>
                <Item to="/kolnovel" note={ARABIC}>
                  {mangaSources.kolnovel.name}
                </Item>
              </Section>
            </>
          ) : (
            <OfflineNote />
          )}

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
        </div>

        <div className="flex shrink-0 flex-col gap-0.5 px-3 py-2">
          {isOnline && toDownloads}
          <Item to="/settings">Settings</Item>
        </div>
        <div className="mx-3 shrink-0 border-t border-line/70 py-2">
          <ProfileLink />
        </div>
      </nav>
      {/* The sidebar's fade would cut it off. */}
      {menu && createPortal(menu, document.body)}
    </aside>
  );
}
