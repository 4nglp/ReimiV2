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
import Tonight from '../components/Tonight';
import YearBanner from '../components/year/YearBanner';
import { ProgressCard } from '../components/continue/GoingCard';
import { EntryGridSkeleton } from '../components/manga/EntryCard';
import { TitleCard } from '../components/profile/Cards';
import useTitleMenu from '../components/profile/useTitleMenu';
import useDetails from '../components/useDetails';
import { bringInLists } from '../components/BringIn';
import { moveElsewhere } from '../components/MoveDialog';
import Menu from '../components/ui/Menu';
import Segmented from '../components/ui/Segmented';
import { Message, Outdated } from '../components/ui/States';
import { say, sayUndo } from '../components/ui/Toast';
import { isIn, put } from '../lib/categories';
import {
  Kind,
  kindOf,
  ownCoverOf,
  useCovers,
  Going,
  usePlaces,
  withNewest,
} from '../lib/continue';
import { isFavorite, setFavorite } from '../lib/favorites';
import { kindOfTitle, useGiven } from '../lib/given';
import markWhole, { canMarkWhole } from '../lib/markWhole';
import { online, opensOffline } from '../lib/online';
import { useFresh } from '../lib/releases';
import { matches } from '../lib/search';
import useRefreshed from '../lib/refresh';
import { SeriesItem, account, favorites, library, prefs } from '../lib/store';
import { countChapters, countEpisodes, countSeries } from '../lib/text';
import { useFirstOf } from '../sources/shown';

const kinds = [
  { value: 'all', label: 'All' },
  { value: 'manga', label: 'Manga' },
  { value: 'novels', label: 'Novels' },
  { value: 'anime', label: 'Anime' },
] as const;

/** How far one is with a title */
const states = [
  { value: 'any', label: 'All' },
  { value: 'going', label: 'In progress' },
  { value: 'fresh', label: 'New' },
  { value: 'unstarted', label: 'Not started' },
  { value: 'done', label: 'Caught up' },
] as const;
type State = (typeof states)[number]['value'];

const MAX_REFRESHED = 12;

/** `hearts` shows the favorites instead, wherever they are kept */
export default function Library({ hearts = false }: { hearts?: boolean }) {
  const { categoryName } = useParams();
  const navigate = useNavigate();
  const kept = library.use();
  const loved = favorites.use();
  const all = hearts ? loved : kept;
  const there = useGiven();
  const { openMenu: openTitle, menu: titleMenu } = useTitleMenu();
  const { ask, details } = useDetails();
  const loggedIn = !!account.use();
  /** The library itself, and not a part of it */
  const whole = !categoryName && !hearts;
  const [menu, setMenu] = useState<{
    item: SeriesItem;
    at: { x: number; y: number };
    event: MouseEvent;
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

  /** One can be in several: something new of what is in progress */
  const isIt = (value: State, item: SeriesItem, place?: Going) =>
    ({
      any: true,
      going: !!place && !place.caughtUp,
      fresh: freshOf(item.path) > 0,
      unstarted: !place,
      done: !!place?.caughtUp,
    })[value];
  const offered = states.filter(({ value }) =>
    series.some((item) => isIt(value, item, placeOf(item))),
  );
  const sorted = offered.length > 2;
  const asked = params.get('state') as State | null;
  // The last one of a kind may just have been read.
  const state = states.find(({ value }) => value === asked)?.value ?? 'any';

  const filtered = (sorted || state !== 'any') && series.length > 1;

  const shown = series
    // New titles are saved at the end.
    .map((item, added) => ({ item, added, place: placeOf(item) }))
    .filter(({ item }) => kind === 'all' || kindOf(item) === kind)
    .filter(({ item }) => !query || matches(item.title, query))
    .filter(({ item, place }) => isIt(state, item, place))
    .sort((a, b) => {
      if (libraryOrder === 'title') {
        return a.item.title.localeCompare(b.item.title);
      }
      const opened = (b.place?.updatedAt ?? 0) - (a.place?.updatedAt ?? 0);
      return (libraryOrder === 'opened' && opened) || b.added - a.added;
    });

  const awayShown = (state === 'any' ? away : [])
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

  const show = (name: 'kind' | 'state', value: string) => {
    if (value === 'all' || value === 'any') params.delete(name);
    else params.set(name, value);
    // Replaces the entry: Back should leave the page, not undo the filter.
    navigate(`${pathname}?${params}`, {
      replace: true,
      state: { keepScroll: true },
    });
  };

  const menuPlace = menu && placeOf(menu.item);
  const canOpen = (path: string) => isOnline || opensOffline(path);
  const markAll = async (item: SeriesItem) => {
    const anime = kindOf(item) === 'anime';
    try {
      const { count, undo } = await markWhole(item.path);
      const many = anime ? countEpisodes(count) : countChapters(count);
      sayUndo(
        `${item.title}: ${many} marked as ${anime ? 'watched' : 'read'}`,
        undo,
      );
    } catch (error) {
      console.error(error);
      say(`${item.title} can’t be reached right now`);
    }
  };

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
      event: e,
      at: box
        ? { x: box.left, y: box.bottom + 8 }
        : { x: e.clientX, y: e.clientY },
    });
  };

  const card = ({ item, place }: (typeof shown)[number]) => (
    <li
      key={item.path}
      data-tour="title"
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
      {whole && !query && <YearBanner />}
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
              onChange={(value) => show('kind', value)}
              options={kinds.filter(
                ({ value }) => value === 'all' || present.has(value),
              )}
            />
          )}
          {total > 1 && (
            <div data-tour="order">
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
            </div>
          )}
        </div>
      )}

      {(filtered || (whole && !query && series.length > 0)) && (
        <div className="mb-6 flex flex-wrap gap-3">
          {filtered && (
            <div data-tour="states">
              <Segmented<State>
                label="How far you are"
                value={state}
                onChange={(value) => show('state', value)}
                options={states.filter(
                  (one) => offered.includes(one) || one.value === state,
                )}
              />
            </div>
          )}
          {whole && !query && <Tonight />}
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
                {loggedIn && (
                  <button
                    type="button"
                    className="btn btn-quiet"
                    onClick={bringInLists}
                  >
                    Bring in your AniList
                  </button>
                )}
              </>
            )
          }
        >
          Add the manga, novels and anime you follow from their pages to keep
          them here.
        </Message>
      )}

      {total > 0 && found === 0 && !query && (
        <Message
          title="No titles like that"
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(pathname, { replace: true })}
            >
              Show all
            </button>
          }
        >
          Nothing here fits what is chosen above.
        </Message>
      )}
      {total > 0 && found === 0 && query && (
        <Message
          title={`Nothing here matches “${query}”`}
          action={
            isOnline && (
              <Link
                to={`/search?q=${encodeURIComponent(query)}`}
                className="btn btn-primary"
              >
                Search everywhere
              </Link>
            )
          }
        >
          {isOnline && 'Every source can look for it at once.'}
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
      {details}

      {menu && (
        <Menu
          at={menu.at}
          title={menu.item.title}
          detail={menuPlace ? withNewest(menuPlace) : 'Not started'}
          onClose={closeMenu}
          items={[
            ...(menuPlace && !menuPlace.caughtUp && canOpen(menuPlace.to)
              ? [
                  {
                    label: 'Continue',
                    note: menuPlace.label,
                    onSelect: () =>
                      navigate(menuPlace.to, { state: menuPlace.opening }),
                  },
                ]
              : []),
            {
              label: 'What it’s about',
              onSelect: () =>
                ask(menu.event, {
                  title: { ...menu.item, coverURL: ownCoverOf(menu.item) },
                }),
            },
            ...(canMarkWhole(menu.item.path) &&
            !menuPlace?.caughtUp &&
            canOpen(menu.item.path)
              ? [
                  {
                    label:
                      kindOf(menu.item) === 'anime'
                        ? 'Mark all as watched'
                        : 'Mark all as read',
                    onSelect: () => markAll(menu.item),
                  },
                ]
              : []),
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
            ...(isOnline
              ? [
                  {
                    label: 'Move to another source',
                    onSelect: () =>
                      moveElsewhere({
                        ...menu.item,
                        posterURL: ownCoverOf(menu.item),
                      }),
                  },
                ]
              : []),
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
