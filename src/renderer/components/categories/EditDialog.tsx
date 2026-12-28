import { FormEvent, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { routeOf } from './dialogs';
import Cover from '../ui/Cover';
import Dialog from '../ui/Dialog';
import { say } from '../ui/Toast';
import { normalize } from '../../lib/anilist';
import {
  MAX_NAME,
  cleanName,
  createCategory,
  fill,
  isIn,
  namedLike,
  renameCategory,
} from '../../lib/categories';
import { isAnime, kindOf, useCovers, usePlaces } from '../../lib/continue';
import { SeriesItem, library } from '../../lib/store';
import { countSeries, safeDecode } from '../../lib/text';

/** Ready-made ones, for the titles that are in the library now */
function useIdeas(series: SeriesItem[]) {
  const placeOf = usePlaces();
  const where = (fits: (item: SeriesItem) => boolean) =>
    series.filter(fits).map(({ path }) => path);
  const ideas = [
    {
      name: 'In progress',
      paths: where((item) => {
        const place = placeOf(item);
        return !!place && !place.caughtUp;
      }),
    },
    {
      name: 'Caught up',
      paths: where((item) => {
        const place = placeOf(item);
        return !!place?.caughtUp && !place.completed;
      }),
    },
    { name: 'Completed', paths: where((item) => !!placeOf(item)?.completed) },
    { name: 'Not started', paths: where((item) => !placeOf(item)) },
    { name: 'Manga', paths: where((item) => kindOf(item) === 'manga') },
    { name: 'Novels', paths: where((item) => kindOf(item) === 'novels') },
    { name: 'Anime', paths: where(isAnime) },
  ];
  // One with everything in it groups nothing.
  return ideas.filter(
    ({ name, paths }) =>
      paths.length > 0 && paths.length < series.length && !namedLike(name),
  );
}

/** Its name and its titles together, for a new one as for an old one */
function Form({
  name: before,
  paths,
  onDone,
}: {
  name?: string;
  paths: string[];
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const series = library.use();
  const ideas = useIdeas(series);
  const [name, setName] = useState(before ?? '');
  const [filter, setFilter] = useState('');
  const [picked, setPicked] = useState(
    () =>
      new Set(
        before
          ? series.filter((item) => isIn(item, before)).map(({ path }) => path)
          : paths,
      ),
  );
  // The ones in it come first, and stay where they are while choosing.
  const [first] = useState(picked);
  const placeOf = usePlaces();
  const coverOf = useCovers();
  const ordered = useMemo(
    () =>
      [...series]
        .map((item) => ({ item, at: placeOf(item)?.updatedAt ?? 0 }))
        .sort(
          (a, b) =>
            Number(first.has(b.item.path)) - Number(first.has(a.item.path)) ||
            b.at - a.at,
        )
        .map(({ item }) => item),
    // The order is only made once per library.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, first],
  );
  const wanted = normalize(filter);
  const visible = ordered.filter(({ title }) =>
    normalize(title).includes(wanted),
  );

  const clean = cleanName(name);
  const taken = namedLike(clean);
  const problem =
    clean && taken && taken !== before ? `You already have “${taken}”.` : '';

  const toggle = (path: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(path)) next.add(path);
      return next;
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!clean || problem) return;
    if (before) {
      const renamed = renameCategory(before, clean);
      if (!renamed) return;
      fill(renamed, [...picked]);
      if (safeDecode(pathname) === `/category/${before}`) {
        navigate(routeOf(renamed), { replace: true });
      }
    } else {
      const made = createCategory(clean, [...picked]);
      if (!made) return;
      say(`${made} is ready`, {
        label: 'Open',
        run: () => navigate(routeOf(made)),
      });
    }
    onDone();
  };

  return (
    <form onSubmit={submit}>
      <input
        // The only thing it can't do without
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        data-tour="category-name"
        aria-label="Name"
        aria-invalid={!!problem}
        placeholder="Name"
        maxLength={MAX_NAME}
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full border-b-2 border-ink/15 bg-transparent pb-2 text-3xl font-bold tracking-[-0.01em] outline-none transition-colors duration-150 placeholder:text-ink/25 focus:border-ink"
      />
      <div className="flex min-h-14 flex-wrap items-center gap-2 py-3">
        {problem && (
          <p role="status" className="text-sm">
            {problem}
          </p>
        )}
        {!before && !clean && ideas.length > 0 && (
          <>
            <span className="me-1 text-sm text-muted">Ideas</span>
            {ideas.map((idea) => (
              <button
                key={idea.name}
                type="button"
                onClick={() => {
                  setName(idea.name);
                  setPicked(new Set(idea.paths));
                }}
                className="rounded-full bg-ink/10 px-3 py-1 text-sm font-medium leading-6 transition-colors duration-150 hover:bg-ink hover:text-paper"
              >
                {idea.name}{' '}
                <span className="tabular-nums opacity-60">
                  {idea.paths.length}
                </span>
              </button>
            ))}
          </>
        )}
      </div>

      {series.length === 0 ? (
        <p className="py-6 text-muted">
          Your library is empty. You can add titles to this category later.
        </p>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-4">
            <p role="status" className="me-auto font-semibold">
              {picked.size
                ? `${countSeries(picked.size)} in it`
                : 'Pick titles'}
            </p>
            {picked.size > 0 && (
              <button
                type="button"
                onClick={() => setPicked(new Set())}
                className="text-sm text-muted transition-colors duration-150 hover:text-ink"
              >
                Clear
              </button>
            )}
            <input
              type="text"
              inputMode="search"
              aria-label="Find a title"
              placeholder="Find a title"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                // Picks the one that was looked for, instead of saving.
                e.preventDefault();
                if (filter && visible[0]) {
                  toggle(visible[0].path);
                  setFilter('');
                }
              }}
              className="field h-10 w-56"
            />
          </div>
          <ul className="-mx-2 grid h-[min(380px,42vh)] grid-cols-[repeat(auto-fill,minmax(96px,1fr))] content-start gap-3 overflow-y-auto overscroll-contain px-2 py-1 [scrollbar-gutter:stable]">
            {visible.map((item) => {
              const on = picked.has(item.path);
              return (
                <li key={item.path}>
                  <button
                    type="button"
                    aria-pressed={on}
                    title={item.title}
                    onClick={() => toggle(item.path)}
                    className="group block w-full text-start"
                  >
                    <span className="relative block">
                      <Cover
                        src={coverOf(item)}
                        title={item.title}
                        className={`motion-move aspect-[2/3] w-full !rounded-lg transition-[transform,opacity] duration-200 ease-out ${on ? 'scale-[0.93]' : picked.size ? 'opacity-55 group-hover:opacity-100' : ''}`}
                      />
                      <span
                        aria-hidden
                        className={`absolute inset-0 rounded-[10px] ring-ink transition-shadow duration-150 ${on ? 'ring-2' : 'group-hover:ring-1'}`}
                      />
                    </span>
                    <bdi
                      className={`mt-1.5 block truncate text-xs transition-colors duration-150 ${on ? 'font-medium' : 'text-muted'}`}
                    >
                      {item.title}
                    </bdi>
                  </button>
                </li>
              );
            })}
            {visible.length === 0 && (
              <li className="col-span-full py-6 text-muted">
                Nothing in your library matches “{filter.trim()}”.
              </li>
            )}
          </ul>
        </>
      )}

      <div className="mt-5 flex justify-end gap-3">
        <button
          type="button"
          onClick={onDone}
          className="btn bg-ink/10 hover:bg-ink/20"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-tour="save-category"
          disabled={!clean || !!problem}
          className="btn btn-primary min-w-40"
        >
          {before ? 'Save' : 'Create category'}
        </button>
      </div>
    </form>
  );
}

export default function EditDialog({
  open,
  name,
  paths = [],
  onClose,
}: {
  open: boolean;
  name?: string;
  paths?: string[];
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={name ? 'Edit category' : 'New category'}
      wide
    >
      <Form name={name} paths={paths} onDone={onClose} />
    </Dialog>
  );
}
