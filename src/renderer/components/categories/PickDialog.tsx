import { FormEvent, useState } from 'react';
import Fan from './Fan';
import Cover from '../ui/Cover';
import Dialog from '../ui/Dialog';
import {
  MAX_NAME,
  cleanName,
  createCategory,
  isIn,
  namedLike,
  put,
} from '../../lib/categories';
import { useCovers } from '../../lib/continue';
import { categories, library } from '../../lib/store';
import { countSeries } from '../../lib/text';

/** The categories of one title. Each click is saved right away. */
export default function PickDialog({
  open,
  path,
  onClose,
}: {
  open: boolean;
  path: string;
  onClose: () => void;
}) {
  const names = categories.use();
  const series = library.use();
  const coverOf = useCovers();
  const item = series.find((entry) => entry.path === path);
  const [draft, setDraft] = useState('');
  const clean = cleanName(draft);
  const known = namedLike(clean);

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!clean) return;
    // Typing the name of one that exists just picks it.
    if (known) put([path], known, true);
    else createCategory(clean, [path]);
    setDraft('');
  };

  return (
    <Dialog open={open} onClose={onClose} title="Add to category">
      {item && (
        <div className="mb-5 flex items-center gap-4">
          <Cover
            src={coverOf(item)}
            title={item.title}
            eager
            className="h-[84px] w-14 !rounded-lg"
          />
          <bdi className="line-clamp-3 font-semibold leading-6">
            {item.title}
          </bdi>
        </div>
      )}
      {names.length > 0 && (
        <ul className="-mx-2 mb-4 max-h-[320px] space-y-1 overflow-y-auto overscroll-contain px-2">
          {names.map((name) => {
            const on = !!item && isIn(item, name);
            const inside = series.filter((entry) => isIn(entry, name));
            return (
              <li key={name}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => put([path], name, !on)}
                  className={`group/fan flex h-[60px] w-full items-center gap-3 rounded-xl px-3 text-start transition-colors duration-150 ${on ? 'bg-ink text-paper' : 'bg-ink/5 hover:bg-ink/10'}`}
                >
                  <span className="w-[72px] shrink-0">
                    <Fan items={inside} className="h-11" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <bdi className="block truncate font-semibold leading-5">
                      {name}
                    </bdi>
                    <span className="text-sm leading-5 opacity-60">
                      {inside.length ? countSeries(inside.length) : 'Empty'}
                    </span>
                  </span>
                  {on && <span className="text-sm font-medium">Added</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form onSubmit={add} className="flex gap-2">
        <input
          aria-label="New category"
          placeholder={
            names.length ? 'New category' : 'Name your first category'
          }
          maxLength={MAX_NAME}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="field min-w-0 flex-1"
        />
        <button
          type="submit"
          disabled={!clean}
          className="btn bg-ink/10 hover:bg-ink/20"
        >
          {known ? 'Add' : 'Create'}
        </button>
      </form>
      <button
        type="button"
        onClick={onClose}
        className="btn btn-primary mt-4 w-full"
      >
        Done
      </button>
    </Dialog>
  );
}
