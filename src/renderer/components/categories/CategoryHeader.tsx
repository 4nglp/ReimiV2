import { useState } from 'react';
import { chooseBanner, editCategory } from './dialogs';
import useCategoryMenu from './useCategoryMenu';
import Backdrop from '../banner/Backdrop';
import { MoreIcon } from '../ui/icons';
import { useArt } from '../../lib/art';
import { Kind, kindOf, useCovers } from '../../lib/continue';
import { sourcesOf } from '../../lib/pictures';
import { SeriesItem, banners } from '../../lib/store';
import { countSeries } from '../../lib/text';

/** How many titles are asked for a picture before a cover has to do */
const MAX_ASKED = 5;

/** The top of a category's page: wide artwork of one of its titles */
export default function CategoryHeader({
  name,
  items,
}: {
  name: string;
  /** Last opened first */
  items: SeriesItem[];
}) {
  const { openMenu, openName, menu } = useCategoryMenu();
  const coverOf = useCovers();
  const [broken, setBroken] = useState<string[]>([]);
  const choice = banners.use()[name];
  // It counts while its title is in here.
  const chosen =
    choice &&
    items.some(({ path }) => path === choice.path) &&
    !broken.includes(choice.picture)
      ? choice.picture
      : undefined;
  const asked = chosen ? [] : items.slice(0, MAX_ASKED);
  const { pictures } = useArt(asked, { enough: 1, atOnce: 1 });
  const picture =
    chosen ??
    asked
      .flatMap(({ path }) => pictures[path]?.pictures ?? [])
      .flatMap(sourcesOf)
      .find((url) => !broken.includes(url));

  const count = (kind: Kind) =>
    items.filter((item) => kindOf(item) === kind).length;
  const kinds = [
    { n: count('manga'), word: 'manga' },
    { n: count('novels'), word: count('novels') === 1 ? 'novel' : 'novels' },
    { n: count('anime'), word: 'anime' },
  ].filter(({ n }) => n > 0);
  const parts = [
    ...(items.length ? [countSeries(items.length)] : []),
    ...(kinds.length > 1 ? kinds.map(({ n, word }) => `${n} ${word}`) : []),
  ];

  return (
    <header
      className={`relative -mx-8 -mt-[88px] mb-8 flex items-end overflow-hidden ${items.length ? 'h-[min(500px,62vh)]' : 'h-[270px]'}`}
      onContextMenu={(e) => openMenu(e, name)}
    >
      {/* The cover until the artwork is here, or when there is none */}
      {items.length > 0 && (
        <Backdrop
          picture={picture}
          src={coverOf(items[0])}
          cover={coverOf(items[0])}
          glow={false}
          onError={(url) => setBroken((all) => [...all, url])}
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(to_top,rgb(0_0_0)_1%,rgb(0_0_0/0.6)_34%,transparent_68%),linear-gradient(to_bottom,rgb(0_0_0/0.65),transparent_110px)]"
      />
      <div className="turn relative w-full px-8 pb-2">
        <h1 className="line-clamp-2 break-words pb-2 text-7xl font-bold leading-[1.05] tracking-[-0.03em]">
          <bdi>{name}</bdi>
        </h1>
        <p className="mt-1 flex gap-4 text-lg text-ink/80">
          {parts.map((part) => (
            <span key={part}>{part}</span>
          ))}
        </p>
        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            data-tour="category-edit"
            onClick={() => editCategory(name)}
            className="btn btn-primary min-w-40"
          >
            {items.length ? 'Edit category' : 'Add titles'}
          </button>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => chooseBanner(name)}
              className="btn bg-ink/15 hover:bg-ink hover:text-paper"
            >
              Change banner
            </button>
          )}
          <button
            type="button"
            data-menu
            aria-label={`More for ${name}`}
            aria-haspopup="menu"
            aria-expanded={openName === name}
            onClick={(e) => openMenu(e, name)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-ink/15 transition-[color,background-color,transform] duration-150 hover:bg-ink hover:text-paper active:scale-95"
          >
            <MoreIcon aria-hidden className="h-6 w-6" />
          </button>
        </div>
      </div>
      {menu}
    </header>
  );
}
