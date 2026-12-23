import { ReactNode, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import CategoryDialog from './CategoryDialog';
import Cover from './ui/Cover';
import {
  AddIcon,
  AnimeActiveIcon,
  AnimeIcon,
  CategoryActiveIcon,
  CategoryIcon,
  DownloadsActiveIcon,
  DownloadsIcon,
  Icon,
  LibraryActiveIcon,
  LibraryIcon,
  MangaActiveIcon,
  MangaIcon,
  SettingsActiveIcon,
  SettingsIcon,
} from './ui/icons';
import { categories, library, progress } from '../lib/store';
import { chapterLabel } from '../lib/text';
import { mangaSources } from '../sources/manga';

const MAX_RECENT = 4;

/** An outline and its filled twin, for when the page is open */
type IconPair = [Icon, Icon];

const icons = {
  library: [LibraryIcon, LibraryActiveIcon],
  category: [CategoryIcon, CategoryActiveIcon],
  manga: [MangaIcon, MangaActiveIcon],
  anime: [AnimeIcon, AnimeActiveIcon],
  downloads: [DownloadsIcon, DownloadsActiveIcon],
  settings: [SettingsIcon, SettingsActiveIcon],
} satisfies Record<string, IconPair>;

function Item({
  to,
  icon,
  children,
  note,
  end,
  className = '',
}: {
  to: string;
  icon: keyof typeof icons;
  children: ReactNode;
  /** Said quietly at the end of the row */
  note?: ReactNode;
  end?: boolean;
  className?: string;
}) {
  const [Outline, Filled] = icons[icon];
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex h-9 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium -outline-offset-2 transition-colors duration-150 ${
          isActive
            ? 'bg-line/80 text-ink'
            : 'text-muted hover:bg-surface hover:text-ink'
        } ${className}`
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <Filled aria-hidden className="h-5 w-5 shrink-0" />
          ) : (
            <Outline aria-hidden className="h-5 w-5 shrink-0" />
          )}
          <span className="min-w-0 flex-1 truncate">{children}</span>
          {!!note && (
            <span className="text-xs font-normal tabular-nums text-muted">
              {note}
            </span>
          )}
        </>
      )}
    </NavLink>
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

/** The last few series read, one click from the page they were left on */
function Recent() {
  const { pathname } = useLocation();
  const items = Object.entries(progress.use())
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_RECENT);
  // The library and the manga home pages already open with this list.
  const listed = pathname === '/' || !!mangaSources[pathname.slice(1)];
  if (listed || items.length === 0) return null;

  return (
    <Section title="Continue reading">
      {items.map(([key, item]) => {
        const slash = key.indexOf('/');
        const manga = encodeURIComponent(key.slice(slash + 1));
        const chapter = encodeURIComponent(item.chapterPath);
        return (
          <Link
            key={key}
            to={`/${key.slice(0, slash)}/read/${manga}/${chapter}`}
            className="flex h-14 shrink-0 items-center gap-3 rounded-lg px-3 -outline-offset-2 transition-colors duration-150 hover:bg-surface"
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
              <bdi className="block truncate text-xs text-muted">
                {chapterLabel(item.chapterTitle)}
              </bdi>
            </span>
          </Link>
        );
      })}
    </Section>
  );
}

export default function SideBar() {
  const [creating, setCreating] = useState(false);
  /** The category just made, which is the only one that animates in */
  const [created, setCreated] = useState('');
  const series = library.use();
  const names = categories.use();

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-e border-line/70 bg-paper">
      <div className="flex h-16 shrink-0 items-center px-6">
        <span className="text-xl font-bold leading-none tracking-[-0.02em]">
          Reimi
        </span>
      </div>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)] [scrollbar-width:none]">
          <Item to="/" end icon="library" note={series.length}>
            Library
          </Item>

          <Section title="Browse">
            <Item to="/3asq" icon="manga" note="Manga">
              {mangaSources['3asq'].name}
            </Item>
            <Item to="/despair" icon="manga" note="Manga">
              {mangaSources.despair.name}
            </Item>
            <Item to="/anime4up" icon="anime" note="Anime">
              Anime4up
            </Item>
          </Section>

          <Section
            title="Categories"
            action={
              <button
                type="button"
                aria-label="New category"
                title="New category"
                onClick={() => setCreating(true)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-[color,background-color,transform] duration-150 hover:bg-surface hover:text-ink active:scale-95 motion-reduce:active:scale-100"
              >
                <AddIcon aria-hidden className="h-4 w-4" />
              </button>
            }
          >
            {names.map((name) => (
              <Item
                key={name}
                icon="category"
                to={`/category/${encodeURIComponent(name)}`}
                note={
                  series.filter((item) => item.categories?.includes(name))
                    .length
                }
                className={name === created ? 'row-in' : ''}
              >
                <bdi>{name}</bdi>
              </Item>
            ))}
            {names.length === 0 && (
              <p className="px-3 text-[13px] leading-5 text-muted">
                Group your library however you like.
              </p>
            )}
          </Section>

          <Recent />
        </div>

        <div className="flex shrink-0 flex-col gap-0.5 px-3 pb-3 pt-2">
          <Item to="/downloads" icon="downloads">
            Downloads
          </Item>
          <Item to="/settings" icon="settings">
            Settings
          </Item>
        </div>
      </nav>
      <CategoryDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreate={setCreated}
      />
    </aside>
  );
}
