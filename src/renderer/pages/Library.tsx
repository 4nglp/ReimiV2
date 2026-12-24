import { MouseEvent, useCallback, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import CategoryDialog from '../components/CategoryDialog';
import Continue from '../components/continue/Continue';
import Cover from '../components/ui/Cover';
import Dialog from '../components/ui/Dialog';
import Menu from '../components/ui/Menu';
import Segmented from '../components/ui/Segmented';
import { Message } from '../components/ui/States';
import { CategoryIcon, MoreIcon, RemoveIcon } from '../components/ui/icons';
import { normalize } from '../lib/anilist';
import { isAnime, usePlaces } from '../lib/continue';
import { sharp } from '../lib/pictures';
import {
  SeriesItem,
  categories,
  deleteCategory,
  library,
  prefs,
} from '../lib/store';
import { countSeries } from '../lib/text';
import { mangaSources } from '../sources/manga';

const kinds = [
  { value: 'all', label: 'All' },
  { value: 'manga', label: 'Manga' },
  { value: 'anime', label: 'Anime' },
] as const;
type Kind = (typeof kinds)[number]['value'];

/** Every word has to be in the title, in any order */
function matches(title: string, query: string) {
  const name = normalize(title);
  return query.split(/\s+/).every((word) => name.includes(normalize(word)));
}

function CategoriesDialog({
  path,
  onClose,
}: {
  path: string | null;
  onClose: () => void;
}) {
  const [creating, setCreating] = useState(false);
  const names = categories.use();
  const item = library.use().find((entry) => entry.path === path);
  const selected = item?.categories ?? [];

  const setSelected = (next: string[]) =>
    library.update((list) =>
      list.map((entry) =>
        entry.path === path ? { ...entry, categories: next } : entry,
      ),
    );

  return (
    <>
      <Dialog
        open={path !== null && !creating}
        onClose={() => {
          if (!creating) onClose();
        }}
        title="Categories"
      >
        <bdi className="mb-4 block text-muted">{item?.title}</bdi>
        {names.length > 0 && (
          <div className="-mx-2 mb-4 max-h-72 overflow-y-auto overscroll-contain">
            {names.map((name) => (
              <label
                key={name}
                className="flex h-11 cursor-pointer items-center gap-3 rounded px-2 hover:bg-surface"
              >
                <input
                  type="checkbox"
                  className="h-[18px] w-[18px] accent-spot"
                  checked={selected.includes(name)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, name]
                        : selected.filter((c) => c !== name),
                    )
                  }
                />
                {name}
              </label>
            ))}
          </div>
        )}
        <div className="flex gap-3">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setCreating(true)}
          >
            New category
          </button>
        </div>
      </Dialog>
      <CategoryDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreate={(name) => setSelected([...selected, name])}
      />
    </>
  );
}

export default function Library() {
  const { categoryName } = useParams();
  const navigate = useNavigate();
  const all = library.use();
  const [menu, setMenu] = useState<{
    item: SeriesItem;
    at: { x: number; y: number };
  } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<SeriesItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const closeMenu = useCallback(() => setMenu(null), []);

  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const query = (params.get('q') ?? '').trim();
  const { libraryOrder } = prefs.use();
  const placeOf = usePlaces();

  const series = categoryName
    ? all.filter((item) => item.categories?.includes(categoryName))
    : all;
  const mixed = series.some(isAnime) && !series.every(isAnime);
  const kind = mixed ? ((params.get('kind') ?? 'all') as Kind) : 'all';

  const shown = series
    // New titles are saved at the end.
    .map((item, added) => ({ item, added, place: placeOf(item) }))
    .filter(
      ({ item }) => kind === 'all' || isAnime(item) === (kind === 'anime'),
    )
    .filter(({ item }) => !query || matches(item.title, query))
    .sort((a, b) => {
      if (libraryOrder === 'title') {
        return a.item.title.localeCompare(b.item.title);
      }
      const opened = (b.place?.at ?? 0) - (a.place?.at ?? 0);
      return (libraryOrder === 'opened' && opened) || b.added - a.added;
    });

  const show = (value: Kind) => {
    if (value === 'all') params.delete('kind');
    else params.set('kind', value);
    // Replaces the entry: Back should leave the page, not undo the filter.
    navigate(`${pathname}?${params}`, {
      replace: true,
      state: { keepScroll: true },
    });
  };

  const openMenu = (e: MouseEvent, item: SeriesItem) => {
    e.preventDefault();
    const button = (e.target as HTMLElement).closest('[data-menu]');
    const box = button?.getBoundingClientRect();
    setMenu({
      item,
      at: box
        ? { x: box.left, y: box.bottom + 4 }
        : { x: e.clientX, y: e.clientY },
    });
  };

  return (
    <div className="px-8 pb-16 pt-6">
      {!categoryName && !query && <Continue />}

      <div className="mb-6 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="font-heading text-3xl font-semibold">
          <bdi>{categoryName ?? 'Library'}</bdi>
        </h1>
        {series.length > 0 && (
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
            options={[...kinds]}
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
        {categoryName && (
          <button
            type="button"
            onClick={() => setDeleting(true)}
            className="btn btn-quiet"
          >
            <RemoveIcon aria-hidden className="h-5 w-5" />
            Delete category
          </button>
        )}
      </div>

      {series.length === 0 && categoryName && (
        <Message title="This category is empty">
          Open the menu on any title in your library and choose Categories to
          add it here.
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
          Add the manga and anime you follow from their pages to keep them here.
        </Message>
      )}

      {series.length > 0 && shown.length === 0 && (
        <Message
          title={`Nothing here matches “${query}”`}
          action={['3asq', 'despair', 'animerco'].map((source) => (
            <Link
              key={source}
              to={`/${source}/search?q=${encodeURIComponent(query)}`}
              className="btn btn-quiet"
            >
              Search {mangaSources[source]?.name ?? 'Animerco'}
            </Link>
          ))}
        >
          Look for it on one of the sites instead.
        </Message>
      )}

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-x-6 gap-y-9">
        {shown.map(({ item, place }) => (
          <li
            key={item.path}
            className="group"
            onContextMenu={(e) => openMenu(e, item)}
          >
            <Link
              to={item.path}
              tabIndex={-1}
              aria-hidden
              className="block rounded-lg"
            >
              <Cover
                src={
                  // Saved before sharper covers were used
                  isAnime(item) ? sharp(item.posterURL) : item.posterURL
                }
                title={item.title}
                className="aspect-[2/3] w-full !rounded-lg [&>img]:group-hover:scale-105"
              />
            </Link>
            <div className="mt-2.5 flex items-start gap-1">
              <Link to={item.path} className="min-w-0 flex-1 rounded-sm">
                <bdi className="line-clamp-2 font-medium leading-6 underline-offset-4 group-hover:underline">
                  {item.title}
                </bdi>
                <bdi className="mt-0.5 block truncate text-sm text-muted">
                  {place?.label ?? 'Not started'}
                </bdi>
              </Link>
              <button
                type="button"
                data-menu
                aria-label={`Options for ${item.title}`}
                aria-haspopup="menu"
                onClick={(e) => openMenu(e, item)}
                className="-me-1 -mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted opacity-0 transition-[opacity,color,background-color] hover:bg-surface hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
              >
                <MoreIcon aria-hidden className="h-[22px] w-[22px]" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      {menu && (
        <Menu
          at={menu.at}
          onClose={closeMenu}
          items={[
            {
              label: 'Categories',
              icon: CategoryIcon,
              onSelect: () => setEditing(menu.item.path),
            },
            {
              label: 'Remove from library',
              icon: RemoveIcon,
              onSelect: () => setRemoving(menu.item),
            },
          ]}
        />
      )}

      <CategoriesDialog path={editing} onClose={() => setEditing(null)} />

      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Remove from library"
      >
        <p className="mb-6 leading-7 text-muted">
          <bdi className="text-ink">{removing?.title}</bdi> will leave your
          library and its categories. Your reading progress is kept.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              library.update((list) =>
                list.filter((item) => item.path !== removing?.path),
              );
              setRemoving(null);
            }}
          >
            Remove
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setRemoving(null)}
          >
            Cancel
          </button>
        </div>
      </Dialog>

      <Dialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete category"
      >
        <p className="mb-6 leading-7 text-muted">
          “{categoryName}” will be deleted. Its titles stay in your library.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              setDeleting(false);
              deleteCategory(categoryName!);
              navigate('/', { replace: true });
            }}
          >
            Delete
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setDeleting(false)}
          >
            Cancel
          </button>
        </div>
      </Dialog>
    </div>
  );
}
