import { useState } from 'react';
import Cover from '../ui/Cover';
import Dialog from '../ui/Dialog';
import { useArt } from '../../lib/art';
import { isIn, setBanner } from '../../lib/categories';
import { useCovers, usePlaces } from '../../lib/continue';
import { Banner, banners, library } from '../../lib/store';

/** AniList answers 30 titles a minute. */
const STEP = 12;

function Form({ name, onDone }: { name: string; onDone: () => void }) {
  const placeOf = usePlaces();
  const coverOf = useCovers();
  const [limit, setLimit] = useState(STEP);
  const [saved] = useState(() => banners.get()[name]);
  // Last opened first, like the page behind it, after the one it has now
  const items = library
    .use()
    .filter((item) => isIn(item, name))
    .map((item) => ({ item, at: placeOf(item)?.updatedAt ?? 0 }))
    .sort(
      (a, b) =>
        Number(b.item.path === saved?.path) -
          Number(a.item.path === saved?.path) || b.at - a.at,
    )
    .map(({ item }) => item);
  const [picked, setPicked] = useState<Banner | undefined>(
    items[0]?.path === saved?.path ? saved : undefined,
  );
  const asked = items.slice(0, limit);
  const { pictures, settled } = useArt(asked);

  // Seasons of one series can share a picture.
  const seen = new Set<string>();
  const options = asked.flatMap(({ path, title }) =>
    (pictures[path]?.pictures ?? []).flatMap((picture) => {
      if (seen.has(picture)) return [];
      seen.add(picture);
      return { path, title, picture };
    }),
  );
  const preview =
    picked?.picture ??
    options[0]?.picture ??
    (settled && items[0] ? coverOf(items[0]) : undefined);

  return (
    <>
      <div className="relative mb-5 flex h-[210px] items-end overflow-hidden rounded-xl bg-black">
        {preview && (
          <Cover
            key={preview}
            src={preview}
            title=""
            eager
            className="!absolute inset-0 !rounded-none"
          />
        )}
        <span
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent to-75%"
        />
        <bdi className="relative line-clamp-1 px-5 pb-4 text-4xl font-bold leading-tight tracking-[-0.02em]">
          {name}
        </bdi>
      </div>

      <ul className="-mx-2 grid h-[min(320px,34vh)] grid-cols-3 content-start gap-3 overflow-y-auto overscroll-contain px-2 py-1 [scrollbar-gutter:stable]">
        <li>
          <button
            type="button"
            aria-pressed={!picked}
            onClick={() => setPicked(undefined)}
            className="group block w-full text-start"
          >
            <span
              className={`flex aspect-[2/1] items-center justify-center rounded-lg bg-ink/[0.07] px-4 text-center text-sm ring-ink transition-shadow duration-150 ${picked ? 'text-muted group-hover:ring-1' : 'ring-2'}`}
            >
              From the title you opened last
            </span>
            <span
              className={`mt-1.5 block text-xs ${picked ? 'text-muted' : 'font-medium'}`}
            >
              Automatic
            </span>
          </button>
        </li>
        {options.map(({ path, title, picture }) => {
          const on = picked?.picture === picture;
          return (
            <li key={picture}>
              <button
                type="button"
                aria-pressed={on}
                title={title}
                onClick={() => setPicked({ path, picture })}
                className="group block w-full text-start"
              >
                <span className="relative block">
                  <Cover
                    src={picture}
                    title={title}
                    className="aspect-[2/1] w-full !rounded-lg"
                  />
                  <span
                    aria-hidden
                    className={`absolute inset-0 rounded-lg ring-ink transition-shadow duration-150 ${on ? 'ring-2' : 'group-hover:ring-1'}`}
                  />
                </span>
                <bdi
                  className={`mt-1.5 block truncate text-xs transition-colors duration-150 ${on ? 'font-medium' : 'text-muted'}`}
                >
                  {title}
                </bdi>
              </button>
            </li>
          );
        })}
        {!settled &&
          [1, 2].map((i) => (
            <li key={i} aria-hidden className="skeleton aspect-[2/1]" />
          ))}
        {settled && options.length === 0 && (
          <li className="col-span-2 self-center px-2 text-sm text-muted">
            No wide artwork was found for these titles, so the page shows a
            cover.
          </li>
        )}
        {settled && items.length > limit && (
          <li className="col-span-full">
            <button
              type="button"
              onClick={() => setLimit(limit + STEP)}
              className="btn w-full bg-ink/10 hover:bg-ink/20"
            >
              Show more
            </button>
          </li>
        )}
      </ul>

      <div className="mt-5 flex justify-end gap-3">
        <button
          type="button"
          onClick={onDone}
          className="btn bg-ink/10 hover:bg-ink/20"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            setBanner(name, picked);
            onDone();
          }}
          className="btn btn-primary min-w-40"
        >
          Save
        </button>
      </div>
    </>
  );
}

/** Which artwork the page of a category shows */
export default function BannerDialog({
  open,
  name,
  onClose,
}: {
  open: boolean;
  name: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Change banner" wide>
      <Form name={name} onDone={onClose} />
    </Dialog>
  );
}
