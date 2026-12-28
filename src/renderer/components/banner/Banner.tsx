import {
  FocusEvent,
  MouseEvent,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';
import Backdrop from './Backdrop';
import TitleLogo from './TitleLogo';
import Cover from '../ui/Cover';
import { NextIcon, PauseIcon, PlayIcon, PreviousIcon } from '../ui/icons';
import { sourcesOf } from '../../lib/pictures';

const MAX_GENRES = 3;

export type Slide = {
  key: string;
  title: string;
  /** The page of the series, and what is there */
  about: string;
  aboutLabel: string;
  coverURL: string;
};

/** What is known about the open one; some of it arrives late */
export type Art = {
  /** Wide pictures, best first */
  pictures: string[];
  /** The cover as large as it comes, for when there are none */
  coverURL?: string;
  /** The title as it is drawn */
  logo?: string;
  description?: string;
  facts: string[];
  genres: string[];
};

const Chip = ({ children }: { children: ReactNode }) => (
  <li className="rounded-md bg-ink/15 px-2.5 py-1 text-sm font-medium leading-5 backdrop-blur-md">
    {children}
  </li>
);

const ARROW =
  'flex h-11 w-9 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-ink/15 active:bg-ink/25';

/** Fills the top of a page, whose content starts with `px-8 pt-6` */
const FRAME =
  'relative -mx-8 -mt-[88px] mb-10 h-[clamp(500px,72vh,720px)] overflow-hidden';

/**
 * One series at a time across the whole page, and the covers of the others to
 * switch to. A click anywhere but on a button opens the page of the series.
 */
export default function Banner({
  label,
  heading = '',
  slides,
  index,
  onOpen,
  art,
  settled,
  rolling,
  onRolling,
  onMenu,
  children,
}: {
  label: string;
  /** Said above the title */
  heading?: string;
  slides: Slide[];
  index: number;
  onOpen: (key: string) => void;
  art?: Art;
  /** Nothing better is coming, so the cover can stand in */
  settled: boolean;
  /** Moves on by itself; left out where it never does */
  rolling?: boolean;
  onRolling?: (rolling: boolean) => void;
  /** Right click, on the banner or on one of the covers */
  onMenu?: (e: MouseEvent, index: number) => void;
  /** Under the title: how far it is, and the buttons */
  children: ReactNode;
}) {
  const [broken, setBroken] = useState<string[]>([]);
  // It waits while a button is pointed at, or it would change under the hand.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const covers = useRef<HTMLUListElement>(null);
  const slide = slides[index];

  useEffect(() => {
    const list = covers.current;
    const cover = list?.children[index] as HTMLElement | undefined;
    if (!list || !cover) return;
    // Not scrollIntoView, which would scroll the page as well
    const middle =
      cover.offsetLeft - (list.clientWidth - cover.offsetWidth) / 2;
    list.scrollTo({ left: middle, behavior: 'smooth' });
  }, [index]);

  const picture = art?.pictures
    .flatMap(sourcesOf)
    .find((url) => url && !broken.includes(url));
  const turn = (step: 1 | -1) =>
    onOpen(slides[(index + step + slides.length) % slides.length].key);

  return (
    <section
      aria-label={label}
      className={`${FRAME} flex items-end`}
      onContextMenu={onMenu && ((e) => onMenu(e, index))}
      // A click focuses too; only the keyboard should hold it.
      onFocus={(e: FocusEvent) =>
        setFocused(e.target.matches(':focus-visible'))
      }
      onBlur={() => setFocused(false)}
    >
      <Backdrop
        picture={picture}
        src={slide.coverURL}
        cover={
          settled && !picture ? art?.coverURL || slide.coverURL : undefined
        }
        onError={(src) => setBroken((all) => [...all, src])}
      />
      {/* Into the page below, and dark enough to read on */}
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(to_top,rgb(0_0_0)_0%,rgb(0_0_0/0.72)_30%,rgb(0_0_0/0.1)_65%,transparent_80%),linear-gradient(to_bottom,rgb(0_0_0/0.85),transparent_130px),linear-gradient(to_right,rgb(0_0_0/0.45),transparent_60%)]"
      />

      <Link
        to={slide.about}
        aria-label={`${slide.title}, ${slide.aboutLabel}`}
        className="absolute inset-0 -outline-offset-4"
      />
      {/* Clicks go through to the link, except on the buttons */}
      <div
        className="pointer-events-none relative flex w-full items-end gap-10 px-8 pb-6 [&_a]:pointer-events-auto [&_button]:pointer-events-auto"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <div key={slide.key} className="turn min-w-0 flex-1">
          {heading && <p className="mb-3 font-medium text-ink/75">{heading}</p>}
          <TitleLogo title={slide.title} src={art?.logo} />
          <ul className="mt-5 flex min-h-7 flex-wrap gap-2">
            {art?.facts.map((fact) => <Chip key={fact}>{fact}</Chip>)}
          </ul>
          <div className="mt-5">{children}</div>
        </div>

        <div className="flex max-w-[50%] shrink-0 flex-col items-end">
          <div
            key={slide.key}
            className="turn hidden max-w-[420px] flex-col min-[1200px]:flex"
          >
            <p
              dir="auto"
              className="line-clamp-3 text-[15px] leading-6 text-ink/90 [text-shadow:0_1px_8px_rgb(0_0_0/0.85)]"
            >
              {art?.description}
            </p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {art?.genres
                .slice(0, MAX_GENRES)
                .map((genre) => <Chip key={genre}>{genre}</Chip>)}
            </ul>
          </div>
          {slides.length > 1 && (
            <div className="mt-6 flex max-w-full items-center gap-1">
              {onRolling && (
                <button
                  type="button"
                  aria-label={rolling ? 'Pause' : 'Play'}
                  title={rolling ? 'Pause' : 'Play'}
                  onClick={() => onRolling(!rolling)}
                  className={ARROW}
                >
                  {rolling ? (
                    <PauseIcon aria-hidden className="h-5 w-5" />
                  ) : (
                    <PlayIcon aria-hidden className="h-5 w-5" />
                  )}
                </button>
              )}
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
              <ul
                ref={covers}
                data-tour="featured"
                className="relative -me-1 ms-2 flex min-w-0 gap-1.5 overflow-x-auto p-1 [scrollbar-width:none]"
              >
                {slides.map((other, i) => (
                  <li key={other.key} className="shrink-0">
                    <button
                      type="button"
                      aria-label={other.title}
                      aria-pressed={i === index}
                      title={other.title}
                      onClick={() => onOpen(other.key)}
                      onContextMenu={
                        onMenu &&
                        ((e) => {
                          e.stopPropagation();
                          onMenu(e, i);
                        })
                      }
                      className={`relative block overflow-hidden rounded-md transition-[opacity,box-shadow] duration-200 ${i === index ? 'ring-2 ring-ink' : 'opacity-60 hover:opacity-100'}`}
                    >
                      <Cover
                        src={other.coverURL}
                        title={other.title}
                        eager
                        className="h-[60px] w-10 !rounded-md"
                      />
                      {/* The time that is left; the next one comes when it is up */}
                      {rolling && i === index && (
                        <span
                          aria-hidden
                          onAnimationEnd={() => turn(1)}
                          className="roll absolute inset-x-0 bottom-0 h-1 bg-ink"
                          style={{
                            animationPlayState:
                              hovered || focused || !settled
                                ? 'paused'
                                : 'running',
                          }}
                        />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function BannerSkeleton() {
  return (
    <div aria-hidden className={`${FRAME} flex items-end bg-surface`}>
      <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
      <div className="relative w-full px-8 pb-6">
        <div className="skeleton h-14 w-2/5 !bg-line" />
        <div className="skeleton mt-6 h-7 w-1/4 !bg-line" />
        <div className="skeleton mt-6 h-11 w-52 !bg-line" />
      </div>
    </div>
  );
}
