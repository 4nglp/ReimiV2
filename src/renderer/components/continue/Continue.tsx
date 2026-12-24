import { ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import Backdrop from './Backdrop';
import Position from './Position';
import TitleLogo from './TitleLogo';
import useContinueMenu from './useContinueMenu';
import Cover from '../ui/Cover';
import { MoreIcon, NextIcon, PreviousIcon } from '../ui/icons';
import { Going, useGoing } from '../../lib/continue';
import { fallbackOf } from '../../lib/pictures';
import { useScene } from '../../lib/scenes';

const MAX_ITEMS = 8;
const MAX_GENRES = 3;

const Chip = ({ children }: { children: ReactNode }) => (
  <li className="rounded-md bg-ink/15 px-2.5 py-1 text-sm font-medium leading-5 backdrop-blur-md">
    {children}
  </li>
);

function actionOf({ kind, position, caughtUp }: Going) {
  if (caughtUp) return 'Read again';
  const verb = kind === 'manga' ? 'reading' : 'watching';
  return `${position ? 'Continue' : 'Start'} ${verb}`;
}

const ARROW =
  'flex h-11 w-9 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-ink/15 active:bg-ink/25';

/**
 * Everything left in the middle, manga and anime, one at a time across the
 * whole page: the last thing opened first. The covers below switch between
 * them; it never does so by itself.
 */
export default function Continue() {
  const items = useGoing().slice(0, MAX_ITEMS);
  const [open, setOpen] = useState('');
  const [broken, setBroken] = useState<string[]>([]);
  const { openMenu, menu } = useContinueMenu();

  const index = Math.max(
    0,
    items.findIndex(({ key }) => key === open),
  );
  const item = items[index];
  const { scene, settled } = useScene(item, items[index + 1]);
  if (!item) return null;

  const picture = scene?.pictures
    .flatMap((url) => [url, fallbackOf(url)])
    .find((url) => url && !broken.includes(url));
  const turn = (step: 1 | -1) =>
    setOpen(items[(index + step + items.length) % items.length].key);

  return (
    <section
      aria-label="Continue"
      className="relative -mx-8 -mt-[88px] mb-10 flex h-[clamp(500px,72vh,720px)] items-end overflow-hidden"
      onContextMenu={(e) => openMenu(e, item)}
    >
      <Backdrop
        picture={picture}
        src={item.coverURL}
        // Only once it is sure that nothing better is coming
        cover={
          settled && !picture ? scene?.coverURL || item.coverURL : undefined
        }
        onError={(src) => setBroken((all) => [...all, src])}
      />
      {/* Into the page below, and dark enough to read on */}
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(to_top,rgb(0_0_0)_0%,rgb(0_0_0/0.72)_30%,rgb(0_0_0/0.1)_65%,transparent_80%),linear-gradient(to_bottom,rgb(0_0_0/0.85),transparent_130px),linear-gradient(to_right,rgb(0_0_0/0.45),transparent_60%)]"
      />

      <div className="relative flex w-full items-end gap-10 px-8 pb-6">
        <div key={item.key} className="turn min-w-0 flex-1">
          <TitleLogo title={item.title} src={scene?.logo} />
          <ul className="mt-5 flex min-h-7 flex-wrap gap-2">
            {scene?.facts.map((fact) => <Chip key={fact}>{fact}</Chip>)}
          </ul>
          <div className="mt-5 max-w-[460px]">
            <p className="mb-2 truncate font-medium">
              <bdi>{item.label}</bdi>
              {item.name && (
                <>
                  {' - '}
                  <bdi>{item.name}</bdi>
                </>
              )}
            </p>
            <Position item={item} />
          </div>
          <div className="mt-5 flex items-center gap-3">
            <Link
              to={item.to}
              state={item.opening}
              className="btn btn-primary min-w-52"
            >
              {actionOf(item)}
            </Link>
            <button
              type="button"
              data-menu
              aria-label={`More for ${item.title}`}
              aria-haspopup="menu"
              onClick={(e) => openMenu(e, item)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-ink/15"
            >
              <MoreIcon aria-hidden className="h-6 w-6" />
            </button>
          </div>
        </div>

        <div className="flex max-w-[50%] shrink-0 flex-col items-end">
          <div
            key={item.key}
            className="turn hidden max-w-[420px] flex-col min-[1200px]:flex"
          >
            <p className="line-clamp-3 text-[15px] leading-6 text-ink/90 [text-shadow:0_1px_8px_rgb(0_0_0/0.85)]">
              {scene?.description}
            </p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {scene?.genres
                .slice(0, MAX_GENRES)
                .map((genre) => <Chip key={genre}>{genre}</Chip>)}
            </ul>
          </div>
          {items.length > 1 && (
            <div className="mt-6 flex max-w-full items-center gap-1">
              <button
                type="button"
                aria-label="Previous series"
                onClick={() => turn(-1)}
                className={ARROW}
              >
                <PreviousIcon aria-hidden className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Next series"
                onClick={() => turn(1)}
                className={ARROW}
              >
                <NextIcon aria-hidden className="h-5 w-5" />
              </button>
              <ul className="-me-1 ms-2 flex min-w-0 gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
                {items.map((other, i) => (
                  <li key={other.key} className="shrink-0">
                    <button
                      type="button"
                      aria-label={other.title}
                      aria-pressed={i === index}
                      title={other.title}
                      onClick={() => setOpen(other.key)}
                      onContextMenu={(e) => {
                        e.stopPropagation();
                        openMenu(e, other);
                      }}
                      className={`block rounded-md transition-[opacity,box-shadow] duration-200 ${i === index ? 'ring-2 ring-ink' : 'opacity-60 hover:opacity-100'}`}
                    >
                      <Cover
                        src={other.coverURL}
                        title={other.title}
                        eager
                        className="h-[66px] w-11 !rounded-md"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      {menu}
    </section>
  );
}
