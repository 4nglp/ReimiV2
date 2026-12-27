import { MouseEvent, useCallback, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import CategoryHeader from '../components/categories/CategoryHeader';
import Showcase from '../components/categories/Showcase';
import { pickCategories } from '../components/categories/dialogs';
import { dragProps } from '../components/categories/useDrop';
import { changePoster } from '../components/PosterDialog';
import NewInLibrary from '../components/NewInLibrary';
import OnlineNow from '../components/profile/OnlineNow';
import Tips from '../components/profile/Tips';
import Continue from '../components/continue/Continue';
import { ProgressCard } from '../components/continue/GoingCard';
import { EntryGridSkeleton } from '../components/manga/EntryCard';
import { TitleCard } from '../components/profile/Cards';
import useTitleMenu from '../components/profile/useTitleMenu';
import Menu from '../components/ui/Menu';
import Segmented from '../components/ui/Segmented';
import { Message, Outdated } from '../components/ui/States';
import { say, sayUndo } from '../components/ui/Toast';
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
import { isFavorite, setFavorite } from '../lib/favorites';
import { kindOfTitle, useGiven } from '../lib/given';
import { online, opensOffline } from '../lib/online';
import { useFresh } from '../lib/releases';
import useRefreshed from '../lib/refresh';
import { SeriesItem, account, favorites, library, prefs } from '../lib/store';
import { countSeries } from '../lib/text';
import { animeSources, isAnimeSource } from '../sources/anime';
import { mangaSources } from '../sources/manga';
import { useFirstOf } from '../sources/shown';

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

/** `hearts` shows the favorites instead, wherever they are kept */
export default function Library({ hearts = false }: { hearts?: boolean }) {
  const { categoryName } = useParams();
  const navigate = useNavigate();
  const kept = library.use();
  const loved = favorites.use();
  const all = hearts ? loved : kept;
  const there = useGiven();
  const { openMenu: openTitle, menu: titleMenu } = useTitleMenu();
  const loggedIn = !!account.use();
  /** The library itself, and not a part of it */
  const whole = !categoryName && !hearts;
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
  const freshOf = useFresh();

  // Last opened first, for the covers that stand for a category
  const isOnline = online.use();
  const firstManga = useFirstOf('Manga');
  const firstAnime = useFirstOf('Anime');
  const opens = ({ path }: SeriesItem) => isOnline || opensOffline(path);
  const latest = [...all].sort(
    (a, b) =>
      // Those that can be opened come first.
      Number(opens(b)) - Number(opens(a)) ||
      (placeOf(b)?.updatedAt ?? 0) - (placeOf(a)?.updatedAt ?? 0),
  );
  const latestIn = latest.filter(
    (item) => categoryName && isIn(item, categoryName),
  );

  const series = categoryName
    ? all.filter((item) => isIn(item, categoryName))
    : all;
  /** Favorites from AniList that weren't opened here yet */
  const away = hearts && isOnline ? there.titles : [];
  const total = series.length + away.length;
  const present = new Set([...series.map(kindOf), ...away.map(kindOfTitle)]);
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

  const awayShown = away
    .filter((title) => kind === 'all' || kindOfTitle(title) === kind)
    .filter(
      ({ name, romaji }) =>
        !query || matches(name, query) || matches(romaji, query),
    );
  if (libraryOrder === 'title') {
    awayShown.sort((a, b) => a.name.localeCompare(b.name));
  }
  const found = shown.length + awayShown.length;
  const here = shown.filter(({ item }) => opens(item));
  const closed = shown.filter(({ item }) => !opens(item));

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
    const at = kept.findIndex(({ path }) => path === item.path);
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

  const setHeart = (item: SeriesItem, on: boolean) => {
    const undo = setFavorite(item, on);
    sayUndo(on ? 'Added to favorites' : 'Removed from favorites', undo);
  };
  const add = (item: SeriesItem) => {
    const { title, posterURL, path } = item;
    library.update((list) => [...list, { title, posterURL, path }]);
    say('Added to your library');
  };
  /** As the library has it, with its categories */
  const inLibrary = menu && kept.find(({ path }) => path === menu.item.path);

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

  const card = ({ item, place }: (typeof shown)[number]) => (
    <li
      key={item.path}
      // Categories only take what is in the library.
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...(kept.some(({ path }) => path === item.path) && dragProps(item))}
    >
      <ProgressCard
        title={item.title}
        coverURL={coverOf(item)}
        to={item.path}
        toLabel={item.title}
        about={item.path}
        going={place}
        fresh={freshOf(item.path)}
        menuOpen={menu?.item.path === item.path}
        onMenu={(e) => openMenu(e, item)}
      >
        {place && !place.caughtUp && (isOnline || opensOffline(place.to)) && (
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
  );

  return (
    <div className="px-8 pb-16 pt-6">
      {whole && !query && <Continue />}
      {whole && !query && <NewInLibrary />}
      {whole && !query && isOnline && <OnlineNow />}
      {whole && !query && all.length > 0 && <Showcase series={latest} />}
      {categoryName && <CategoryHeader name={categoryName} items={latestIn} />}

      {/* A category with one title has nothing to sort. */}
      {(!categoryName || series.length > 1) && (
        <div className="mb-6 flex min-h-11 flex-wrap items-center justify-end gap-x-4 gap-y-3">
          {!categoryName && (
            <h1
              className={`font-heading text-3xl font-semibold ${total ? '' : 'me-auto'}`}
            >
              {hearts ? 'Favorites' : 'Library'}
            </h1>
          )}
          {(!categoryName || found < total) && total > 0 && (
            <span role="status" className="me-auto text-muted">
              {found < total && `${found} of `}
              {countSeries(total)}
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
          {total > 1 && (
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
      {hearts && isOnline && there.error && (
        <Outdated source="AniList" retry={there.retry} />
      )}
      {total === 0 && hearts && there.loading && isOnline && (
        <EntryGridSkeleton count={12} />
      )}
      {total === 0 && hearts && !(there.loading && isOnline) && (
        <Message title="No favorites yet">
          Give a title a heart on its page, next to the library button, to keep
          it here.
          {!loggedIn &&
            ' Log in to AniList in Settings to see those you have there.'}
        </Message>
      )}
      {series.length === 0 && whole && (
        <Message
          title="Your library is empty"
          action={
            isOnline && (
              <>
                {firstManga && (
                  <Link to={`/${firstManga}`} className="btn btn-primary">
                    Browse manga
                  </Link>
                )}
                {firstAnime && (
                  <Link to={`/${firstAnime}`} className="btn btn-quiet">
                    Browse anime
                  </Link>
                )}
              </>
            )
          }
        >
          Add the manga, novels and anime you follow from their pages to keep
          them here.
        </Message>
      )}

      {total > 0 && found === 0 && (
        <Message
          title={`Nothing here matches “${query}”`}
          action={
            isOnline &&
            [
              'atsumaru',
              'despair',
              '3asq',
              'despair-novels',
              'kolnovel',
              'anizone',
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
            ))
          }
        >
          {isOnline && 'Look for it on one of the sites instead.'}
        </Message>
      )}

      {here.length > 0 && <ul className="covers">{here.map(card)}</ul>}

      {closed.length > 0 && (
        <section
          aria-label="Not downloaded"
          className={here.length ? 'mt-14' : ''}
        >
          <h2 className="font-heading text-2xl font-semibold">
            Not downloaded
          </h2>
          <p className="mb-6 mt-1 text-muted">
            {here.length
              ? 'These open again once you’re connected.'
              : 'Titles you download can be opened here without a connection. The rest open again once you’re connected.'}
          </p>
          <ul className="covers opacity-45 grayscale">{closed.map(card)}</ul>
        </section>
      )}

      {awayShown.length > 0 && (
        <section
          aria-label="On AniList"
          className={shown.length ? 'mt-14' : ''}
        >
          <h2 className="font-heading text-2xl font-semibold">On AniList</h2>
          <p className="mb-6 mt-1 text-muted">Pick one to find it on a site.</p>
          <ul className="covers">
            {awayShown.map((title) => (
              <TitleCard key={title.id} title={title} onOpen={openTitle} />
            ))}
          </ul>
        </section>
      )}
      {whole && !query && isOnline && (
        <div className="mt-14 empty:hidden">
          <Tips />
        </div>
      )}
      {titleMenu}

      {menu && (
        <Menu
          at={menu.at}
          title={menu.item.title}
          detail={menuPlace ? withNewest(menuPlace) : 'Not started'}
          onClose={closeMenu}
          items={[
            inLibrary
              ? {
                  label: 'Add to category',
                  note: inLibrary.categories?.length
                    ? `In ${inLibrary.categories.length}`
                    : undefined,
                  onSelect: () => pickCategories(inLibrary),
                }
              : {
                  label: 'Add to library',
                  onSelect: () => add(menu.item),
                },
            isFavorite(loved, [menu.item.path])
              ? {
                  label: 'Remove from favorites',
                  onSelect: () => setHeart(menu.item, false),
                }
              : {
                  label: 'Add to favorites',
                  onSelect: () => setHeart(menu.item, true),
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
            ...(inLibrary && !hearts
              ? [
                  {
                    label: 'Remove from library',
                    separated: true,
                    hold: true,
                    onSelect: () => remove(inLibrary),
                  },
                ]
              : []),
          ]}
        />
      )}
    </div>
  );
}
