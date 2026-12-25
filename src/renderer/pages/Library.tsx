import { MouseEvent, useCallback, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import CategoryHeader from '../components/categories/CategoryHeader';
import Showcase from '../components/categories/Showcase';
import { pickCategories } from '../components/categories/dialogs';
import { dragProps } from '../components/categories/useDrop';
import { changePoster } from '../components/PosterDialog';
import Continue from '../components/continue/Continue';
import { ProgressCard } from '../components/continue/GoingCard';
import Menu from '../components/ui/Menu';
import Segmented from '../components/ui/Segmented';
import { Message } from '../components/ui/States';
import { sayUndo } from '../components/ui/Toast';
import { normalize } from '../lib/anilist';
import { isIn, put } from '../lib/categories';
import {
  Kind,
  kindOf,
  ownCoverOf,
  useCovers,
  usePlaces,
  withNewest,
} from '../lib/continue';
import { useRefreshed } from '../lib/marks';
import { SeriesItem, library, prefs } from '../lib/store';
import { countSeries } from '../lib/text';
import { animeSources, isAnimeSource } from '../sources/anime';
import { mangaSources } from '../sources/manga';

const kinds = [
  { value: 'all', label: 'All' },
  { value: 'manga', label: 'Manga' },
  { value: 'novels', label: 'Novels' },
  { value: 'anime', label: 'Anime' },
] as const;

const MAX_REFRESHED = 12;

/** Every word has to be in the title, in any order */
function matches(title: string, query: string) {
  const name = normalize(title);
  return query.split(/\s+/).every((word) => name.includes(normalize(word)));
}

export default function Library() {
  const { categoryName } = useParams();
  const navigate = useNavigate();
  const all = library.use();
  const [menu, setMenu] = useState<{
    item: SeriesItem;
    at: { x: number; y: number };
  } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const query = (params.get('q') ?? '').trim();
  const { libraryOrder } = prefs.use();
  const placeOf = usePlaces();
  const coverOf = useCovers();

  // Last opened first, for the covers that stand for a category
  const latest = [...all].sort(
    (a, b) => (placeOf(b)?.updatedAt ?? 0) - (placeOf(a)?.updatedAt ?? 0),
  );
  const latestIn = latest.filter(
    (item) => categoryName && isIn(item, categoryName),
  );

  const series = categoryName
    ? all.filter((item) => isIn(item, categoryName))
    : all;
  const present = new Set(series.map(kindOf));
  const wanted = (params.get('kind') ?? 'all') as Kind | 'all';
  const mixed = present.size > 1;
  const kind =
    mixed && wanted !== 'all' && present.has(wanted) ? wanted : 'all';

  const shown = series
    // New titles are saved at the end.
    .map((item, added) => ({ item, added, place: placeOf(item) }))
    .filter(({ item }) => kind === 'all' || kindOf(item) === kind)
    .filter(({ item }) => !query || matches(item.title, query))
    .sort((a, b) => {
      if (libraryOrder === 'title') {
        return a.item.title.localeCompare(b.item.title);
      }
      const opened = (b.place?.updatedAt ?? 0) - (a.place?.updatedAt ?? 0);
      return (libraryOrder === 'opened' && opened) || b.added - a.added;
    });

  // The last opened ones; asking for the whole library would take too long.
  useRefreshed(
    shown
      .flatMap(({ place }) => place ?? [])
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_REFRESHED),
  );

  const show = (value: Kind | 'all') => {
    if (value === 'all') params.delete('kind');
    else params.set('kind', value);
    // Replaces the entry: Back should leave the page, not undo the filter.
    navigate(`${pathname}?${params}`, {
      replace: true,
      state: { keepScroll: true },
    });
  };

  const menuPlace = menu && placeOf(menu.item);

  const remove = (item: SeriesItem) => {
    const at = all.findIndex(({ path }) => path === item.path);
    library.update((list) => list.filter(({ path }) => path !== item.path));
    sayUndo('Removed from your library', () =>
      library.update((list) =>
        list.some(({ path }) => path === item.path)
          ? list
          : [...list.slice(0, at), item, ...list.slice(at)],
      ),
    );
  };

  const takeOut = (item: SeriesItem, name: string) =>
    sayUndo(`${item.title} left ${name}`, put([item.path], name, false));

  const openMenu = (e: MouseEvent, item: SeriesItem) => {
    e.preventDefault();
    const button = (e.target as HTMLElement).closest('[data-menu]');
    const box = button?.getBoundingClientRect();
    setMenu({
      item,
      at: box
        ? { x: box.left, y: box.bottom + 8 }
        : { x: e.clientX, y: e.clientY },
    });
  };

  return (
    <div className="px-8 pb-16 pt-6">
      {!categoryName && !query && <Continue />}
      {!categoryName && !query && all.length > 0 && (
        <Showcase series={latest} />
      )}
      {categoryName && <CategoryHeader name={categoryName} items={latestIn} />}

      {/* A category with one title has nothing to sort. */}
      {(!categoryName || series.length > 1) && (
        <div className="mb-6 flex min-h-11 flex-wrap items-center justify-end gap-x-4 gap-y-3">
          {!categoryName && (
            <h1
              className={`font-heading text-3xl font-semibold ${series.length ? '' : 'me-auto'}`}
            >
              Library
            </h1>
          )}
          {(!categoryName || shown.length < series.length) &&
            series.length > 0 && (
              <span role="status" className="me-auto text-muted">
                {shown.length < series.length && `${shown.length} of `}
                {countSeries(series.length)}
              </span>
            )}
          {mixed && (
            <Segmented
              label="Show"
              value={kind}
              onChange={show}
              options={kinds.filter(
                ({ value }) => value === 'all' || present.has(value),
              )}
            />
          )}
          {series.length > 1 && (
            <Segmented
              label="Order"
              value={libraryOrder}
              onChange={(order) =>
                prefs.update((prev) => ({ ...prev, libraryOrder: order }))
              }
              options={[
                { value: 'opened', label: 'Last opened' },
                { value: 'added', label: 'Last added' },
                { value: 'title', label: 'A to Z' },
              ]}
            />
          )}
        </div>
      )}

      {series.length === 0 && categoryName && (
        <Message title="Nothing in here yet">
          Pick titles with the button above, or drag any cover from your library
          onto its name in the sidebar.
        </Message>
      )}
      {series.length === 0 && !categoryName && (
        <Message
          title="Your library is empty"
          action={
            <>
              <Link to="/3asq" className="btn btn-primary">
                Browse manga
              </Link>
              <Link to="/animerco" className="btn btn-quiet">
                Browse anime
              </Link>
            </>
          }
        >
          Add the manga, novels and anime you follow from their pages to keep
          them here.
        </Message>
      )}

      {series.length > 0 && shown.length === 0 && (
        <Message
          title={`Nothing here matches “${query}”`}
          action={[
            '3asq',
            'despair',
            'despair-novels',
            'kolnovel',
            'animerco',
            'shahiid',
          ].map((source) => (
            <Link
              key={source}
              to={`/${source}/search?q=${encodeURIComponent(query)}`}
              className="btn btn-quiet"
            >
              Search{' '}
              {isAnimeSource(source)
                ? animeSources[source]
                : mangaSources[source].name}
            </Link>
          ))}
        >
          Look for it on one of the sites instead.
        </Message>
      )}

      <ul className="covers">
        {shown.map(({ item, place }) => (
          <li
            key={item.path}
            // eslint-disable-next-line react/jsx-props-no-spreading
            {...dragProps(item)}
          >
            <ProgressCard
              title={item.title}
              coverURL={coverOf(item)}
              to={item.path}
              toLabel={item.title}
              about={item.path}
              going={place}
              menuOpen={menu?.item.path === item.path}
              onMenu={(e) => openMenu(e, item)}
            >
              {place && !place.caughtUp && (
                <Link
                  to={place.to}
                  state={place.opening}
                  className="btn btn-primary h-10 w-full"
                >
                  Continue
                </Link>
              )}
            </ProgressCard>
          </li>
        ))}
      </ul>

      {menu && (
        <Menu
          at={menu.at}
          title={menu.item.title}
          detail={menuPlace ? withNewest(menuPlace) : 'Not started'}
          onClose={closeMenu}
          items={[
            {
              label: 'Add to category',
              note: menu.item.categories?.length
                ? `In ${menu.item.categories.length}`
                : undefined,
              onSelect: () => pickCategories(menu.item),
            },
            {
              label: 'Change poster',
              onSelect: () =>
                changePoster({
                  title: menu.item.title,
                  own: ownCoverOf(menu.item),
                  paths: [menu.item.path],
                }),
            },
            ...(categoryName
              ? [
                  {
                    label: 'Take out of this category',
                    onSelect: () => takeOut(menu.item, categoryName),
                  },
                ]
              : []),
            {
              label: 'Remove from library',
              separated: true,
              hold: true,
              onSelect: () => remove(menu.item),
            },
          ]}
        />
      )}
    </div>
  );
}
