import {
  MouseEvent,
  ReactNode,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import { newCategory, routeOf } from './categories/dialogs';
import useCategoryMenu from './categories/useCategoryMenu';
import useDrop from './categories/useDrop';
import useSort, { useCategoryNames, useSlide } from './categories/useSort';
import { OfflineNote } from './Offline';
import ProfileLink from './profile/ProfileLink';
import { AddIcon } from './ui/icons';
import { hasCloud } from '../lib/cloud';
import { useGiven } from '../lib/given';
import {
  downloadQueue,
  downloads,
  favorites,
  library,
  prefs,
} from '../lib/store';
import { isIn } from '../lib/categories';
import { useUnread } from '../lib/chat';
import { useNewCount } from '../lib/news';
import { around } from '../lib/presence';
import { online } from '../lib/online';
import closedGroups from '../lib/sidebar';
import { SourceItem, useSourceGroups } from '../sources/shown';

const LANGUAGES: Record<SourceItem['language'], string> = {
  AR: 'Arabic',
  EN: 'English',
  // Its subtitles come in up to about 15.
  Multi: 'Several languages',
};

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
        `flex h-9 shrink-0 [@media(max-height:900px)]:h-8 items-center rounded-lg px-3 text-sm font-medium -outline-offset-2 transition-colors duration-150 ${
          // So that the longest name fits beside it
          recommended ? 'gap-1' : 'gap-3'
        } ${
          isActive
            ? 'bg-line/80 text-ink'
            : `${recommended ? 'text-ink' : 'text-muted'} hover:bg-surface hover:text-ink`
        }`
      }
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {recommended && (
        <span className="rounded-md bg-ink/10 px-[5px] pt-px text-[11px] leading-[17px] text-ink">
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

/** The sources of one kind, which can be closed to make room */
function Sources({
  kind,
  sources,
  isFolded,
}: {
  kind: string;
  sources: SourceItem[];
  isFolded: boolean;
}) {
  const [, open] = useLocation().pathname.split('/');
  // The one that is open stays in sight.
  const shown = isFolded
    ? sources.filter(({ id, recommended }) => recommended || id === open)
    : sources;
  const hidden = sources.length - shown.length;
  return (
    <section
      aria-label={kind}
      className="mt-6 flex flex-col gap-0.5 [@media(max-height:900px)]:mt-3"
    >
      <h2>
        <button
          type="button"
          aria-expanded={!isFolded}
          onClick={() =>
            prefs.update((all) => ({
              ...all,
              folded: { ...all.folded, [kind]: !isFolded },
            }))
          }
          className="group flex h-8 w-full items-center justify-between rounded-lg px-3 text-[13px] font-medium text-ink -outline-offset-2 transition-colors duration-150 hover:bg-surface"
        >
          {kind}
          <span
            className={`text-xs font-normal text-muted transition-opacity duration-150 ${isFolded ? '' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`}
          >
            {isFolded ? hidden > 0 && `Show ${hidden}` : 'Hide'}
          </span>
        </button>
      </h2>
      {shown.map(({ id, name, language, recommended }) => (
        <Item
          key={id}
          to={`/${id}`}
          recommended={recommended}
          note={
            <abbr title={LANGUAGES[language]} className="no-underline">
              {language}
            </abbr>
          }
        >
          {name}
        </Item>
      ))}
    </section>
  );
}

/** Each fades out at its end, where there may be more. */
const SCROLLS =
  'flex flex-col overflow-y-auto overscroll-contain px-3 pb-4 [mask-image:linear-gradient(to_bottom,black_calc(100%-16px),transparent)] [scrollbar-width:none]';

function useWindowHeight() {
  return useSyncExternalStore(
    (listener) => {
      window.addEventListener('resize', listener);
      return () => window.removeEventListener('resize', listener);
    },
    () => window.innerHeight,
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
  const groups = useSourceGroups();
  const height = useWindowHeight();
  const closed = closedGroups(groups, names.length, height, prefs.use().folded);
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
        <div className={`min-h-0 shrink ${SCROLLS}`}>
          <Item to="/" end note={series.length}>
            Library
          </Item>
          <Item to="/favorites" note={loved || undefined}>
            Favorites
          </Item>
          {isOnline && <Item to="/calendar">Calendar</Item>}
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
            <div data-tour="sources">
              {groups.map(({ kind, sources }) => (
                <Sources
                  key={kind}
                  kind={kind}
                  sources={sources}
                  isFolded={closed.has(kind)}
                />
              ))}
            </div>
          ) : (
            <OfflineNote />
          )}
        </div>

        {/* Apart from the sources, so it is always in sight */}
        <div className={`max-h-[42%] shrink-0 grow ${SCROLLS}`}>
          <Section
            title="Categories"
            action={
              <button
                type="button"
                data-tour="new-category"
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
