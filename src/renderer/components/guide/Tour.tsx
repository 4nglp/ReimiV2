import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Shelf from './Shelf';
import { sourceToRead, sourceToWatch, firstSource } from './tours';
import { CloseIcon } from '../ui/icons';
import { say } from '../ui/Toast';
import {
  Box,
  Playing,
  Step,
  bubbleWidth,
  findTarget,
  pageKind,
  placeBubble,
  touring,
} from '../../lib/guide';
import { online, opensOffline } from '../../lib/online';
import { library, releases } from '../../lib/store';
import { safeDecode } from '../../lib/text';
import { aboutEpisode, isAnimeSource, pageOf } from '../../sources/anime';

/** How long something may take to be there: a form, or a page of a site */
const SOON = 1500;
const LOADING = 12_000;
const LOOK_EVERY = 60;
/** Around what is pointed at */
const ROOM = 6;

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const pathOf = (address: string) => address.split('?')[0];

/** One from the library if there is, as it is known already */
function titleInLibrary(kind: 'anime' | 'manga') {
  return library.get().find(({ path }) => {
    const isAnime = isAnimeSource(path.split('/')[1]);
    return (
      isAnime === (kind === 'anime') &&
      (online.get() || opensOffline(path)) &&
      // Opening its page would take away the mark that something is new.
      !releases.get()[safeDecode(path)]?.fresh
    );
  })?.path;
}

/** A movie has no episodes to show. */
const linksTo = (source: string) =>
  ['manga', 'seasons', 'animes']
    .map((kind) => `main a[href^="/${source}/${kind}/"]`)
    .join();

/** The windows and menus that aren't part of the guide */
const openDialogs = () =>
  [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].filter(
    (one) => !one.matches('[data-guide]'),
  );

function closeOthers(target?: Element) {
  openDialogs()
    .filter((one) => !target || !one.contains(target))
    .forEach((one) => one.close());
  // They close when something beside them is pressed. The right button, as
  // the left one would also take the next click.
  if (!target?.closest('[role="menu"]')) {
    document.dispatchEvent(
      new PointerEvent('pointerdown', { button: 2, bubbles: true }),
    );
  }
}

function boxOf(el: Element): Box {
  const { left, top, right, bottom } = el.getBoundingClientRect();
  const x = Math.max(4, left - ROOM);
  const y = Math.max(4, top - ROOM);
  return {
    x,
    y,
    width: Math.min(window.innerWidth - 4, right + ROOM) - x,
    height: Math.min(window.innerHeight - 4, bottom + ROOM) - y,
  };
}

const same = (a: Box | null, b: Box | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height);

/** Whether all of it can be seen where it is: not cut off by what it is in */
function isInSight(el: Element) {
  const { left, top, right, bottom } = el.getBoundingClientRect();
  for (let one = el.parentElement; one; one = one.parentElement) {
    if (getComputedStyle(one).overflow !== 'visible') {
      const box = one.getBoundingClientRect();
      // The top bar floats over what is scrolled.
      const bar = one.matches('main') && one.scrollTop > 0 ? 64 : 0;
      if (
        top < box.top + bar ||
        bottom > box.bottom ||
        left < box.left ||
        right > box.right
      )
        return false;
    }
  }
  return top >= 0 && bottom <= window.innerHeight;
}

function bringInSight(el: Element) {
  if (isInSight(el)) return;
  const isTall = el.clientHeight > window.innerHeight * 0.6;
  el.scrollIntoView({ block: isTall ? 'start' : 'center', inline: 'nearest' });
  if (isTall) el.closest('main')?.scrollBy(0, -96);
}

/**
 * Goes through the steps on the real pages. It is a window over everything, so
 * nothing below can be pressed by accident, also not in a form that is open.
 * It opens pages and forms itself, and never what saves or removes something.
 */
function Player({ tour }: { tour: Playing }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const address = useRef('');
  address.current = pathname + search;

  const [steps, setSteps] = useState(tour.steps);
  const [at, setAt] = useState(0);
  /** Which of them it has got to */
  const [ready, setReady] = useState<Step | null>(null);
  const [slow, setSlow] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  const [place, setPlace] = useState({ x: 0, y: 0 });
  const target = useRef<HTMLElement>();
  const back = useRef(false);
  /** Where each was shown, to go back there */
  const pages = useRef(new Map<Step, string>());
  const layer = useRef<HTMLDialogElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  const step = steps[at];

  const end = useCallback(() => touring.set(null), []);

  /** Over whatever was opened since, as the last one that opens is on top */
  const raise = useCallback(() => {
    const el = layer.current;
    if (!el) return;
    if (el.open) el.close();
    el.showModal();
  }, []);

  useLayoutEffect(() => {
    raise();
    const el = layer.current;
    // Gives the focus back to where it was
    return () => el?.close();
  }, [raise]);

  useEffect(() => {
    let active = true;
    const wait = async (find: () => HTMLElement | undefined, ms: number) => {
      const until = Date.now() + ms;
      while (active) {
        const found = find();
        if (found || Date.now() > until) return found;
        // One look after the other
        // eslint-disable-next-line no-await-in-loop
        await pause(LOOK_EVERY);
      }
      return undefined;
    };
    const goTo = (path: string) => {
      if (path === address.current) return false;
      closeOthers();
      navigate(path);
      return true;
    };

    /** A title's page; false when there is none to open */
    const openTitle = async (kind: 'anime' | 'manga' | 'new') => {
      const here = pageKind(pathOf(address.current));
      if (here === kind || (kind === 'new' && /^(anime|manga)$/.test(here)))
        return true;
      const own = kind !== 'new' && titleInLibrary(kind);
      if (own) return goTo(own);
      const source = {
        anime: sourceToWatch,
        manga: sourceToRead,
        new: firstSource,
      }[kind]();
      if (!source || !online.get()) return false;
      goTo(`/${source}`);
      const episodes = 'main a[href^="/es/"]:not([href^="/es/movies/"])';
      const link = await wait(
        () => findTarget(linksTo(source)) ?? findTarget(episodes),
        LOADING,
      );
      if (!link || !active) return false;
      const path = link.getAttribute('href')!;
      // Opening an episode would start it, so its anime is looked up instead.
      if (path.startsWith('/es/')) {
        const { key } = await aboutEpisode(safeDecode(path.slice(4)));
        if (active) navigate(pageOf(key));
      } else link.click();
      return true;
    };

    const arrive = async () => {
      const seen = pages.current.get(step);
      let isLoading = false;
      if (back.current && seen) isLoading = goTo(seen);
      else if (step.open) {
        const isOpen = await openTitle(step.open).catch(() => false);
        if (!isOpen) return undefined;
        isLoading = true;
      } else if (step.to) {
        isLoading = goTo(typeof step.to === 'string' ? step.to : step.to());
      }
      // The page before it is still there until the next frame.
      if (isLoading) await pause(LOOK_EVERY);
      const patience = isLoading ? LOADING : SOON;
      const opener = step.press ?? step.menu;
      // A form that is still fading in isn't opened twice.
      if (opener && !findTarget(step.at, false)) {
        const button = await wait(() => findTarget(opener, false), patience);
        if (!button || !active) return undefined;
        button.scrollIntoView({ block: 'nearest' });
        if (step.press) button.click();
        else {
          const { left, top, width, height } = button.getBoundingClientRect();
          button.dispatchEvent(
            new MouseEvent('contextmenu', {
              bubbles: true,
              cancelable: true,
              clientX: left + width / 2,
              clientY: top + height / 2,
            }),
          );
        }
        // It may still be fading in.
        return wait(() => findTarget(step.at, false), SOON);
      }
      return wait(() => findTarget(step.at), patience);
    };

    setSlow(false);
    const timer = setTimeout(() => setSlow(true), 400);
    arrive()
      .then((found) => {
        if (!active) return;
        clearTimeout(timer);
        if (!found) {
          // It isn't there for them, so it doesn't count either.
          const left = steps.filter((one) => one !== step);
          if (!left.length) {
            say('There is nothing to show for this yet');
            end();
            return;
          }
          if (!back.current && at >= left.length) {
            end();
            return;
          }
          setSteps(left);
          setAt(Math.max(0, back.current ? at - 1 : at));
          return;
        }
        closeOthers(found);
        if (openDialogs().length) raise();
        bringInSight(found);
        pages.current.set(step, address.current);
        target.current = found;
        setBox(boxOf(found));
        setReady(step);
      })
      .catch(console.error);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // A step that is left out changes both at once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // What it points at may move: a list loads above it, the window changes.
  useEffect(() => {
    if (ready !== step) return undefined;
    let frame = 0;
    const follow = () => {
      if (!target.current?.isConnected) target.current = findTarget(step.at);
      const now = target.current ? boxOf(target.current) : null;
      setBox((before) => (same(before, now) ? before : now));
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [ready, step]);

  const isReady = ready === step;
  useLayoutEffect(() => {
    if (!isReady || !bubble.current) return;
    const room = { width: window.innerWidth, height: window.innerHeight };
    // Its height follows from it, which is what is measured next.
    bubble.current.style.width = box ? `${bubbleWidth(box, room)}px` : '';
    const { offsetWidth: width, offsetHeight: height } = bubble.current;
    setPlace(
      box
        ? placeBubble(box, { width, height }, room)
        : { x: (room.width - width) / 2, y: (room.height - height) / 2 },
    );
  }, [isReady, box, step]);
  useEffect(() => {
    if (isReady) next.current?.focus({ preventScroll: true });
  }, [isReady, step]);

  const isLast = at === steps.length - 1;
  const go = useCallback(
    (by: 1 | -1) => {
      if (!isReady || (by < 0 && at === 0)) return;
      if (by > 0 && isLast) {
        end();
        return;
      }
      back.current = by < 0;
      setAt(at + by);
    },
    [at, end, isLast, isReady],
  );

  // First of all, as the page below and the reader have keys of their own
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isOwn = !!bubble.current?.contains(e.target as Node);
      if (e.key === 'Escape') end();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Tab' || (isOwn && /^(Enter| )$/.test(e.key))) {
        e.stopImmediatePropagation();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [end, go]);

  // Menus and panels below close when something else is pressed, and the
  // player changes its volume with the wheel.
  useEffect(() => {
    const el = layer.current!;
    const keep = (e: Event) => e.stopPropagation();
    const kinds = ['pointerdown', 'mousedown', 'wheel', 'contextmenu'];
    kinds.forEach((kind) => el.addEventListener(kind, keep, { passive: true }));
    return () => kinds.forEach((kind) => el.removeEventListener(kind, keep));
  }, []);

  return (
    <dialog
      ref={layer}
      data-guide
      aria-label="Guide"
      onCancel={(e) => {
        e.preventDefault();
        end();
      }}
      className="m-0 h-screen max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 text-ink backdrop:bg-transparent"
    >
      {isReady && box ? (
        <div
          aria-hidden
          data-spot
          className="absolute rounded-xl shadow-[0_0_0_200vmax_rgb(0_0_0/0.68)] outline outline-2 outline-ink"
          style={{
            left: box.x,
            top: box.y,
            width: box.width,
            height: box.height,
          }}
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-black/70" />
      )}

      {!isReady && slow && (
        <div className="fade-in absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-6 rounded-[14px] border border-ink/15 bg-surface p-3 ps-5">
          <span role="status">Opening the page</span>
          <button
            type="button"
            className="btn bg-ink/10 hover:bg-ink/20"
            onClick={end}
          >
            Close
          </button>
        </div>
      )}

      {isReady && (
        <div
          ref={bubble}
          data-bubble
          className="absolute w-[340px] max-w-[calc(100vw-32px)] rounded-[14px] border border-ink/15 bg-surface p-5 shadow-[0_20px_50px_rgb(0_0_0/0.6)]"
          style={{ left: place.x, top: place.y }}
        >
          <div aria-live="polite" className="pe-9">
            <h2 className="font-semibold leading-6">{step.title}</h2>
            <p className="mt-1.5 text-[15px] leading-6 text-ink/75">
              {step.text}
            </p>
            <span className="sr-only">
              Step {at + 1} of {steps.length}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close"
            title="Close (Esc)"
            onClick={end}
            className="absolute end-3 top-3 flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-ink hover:text-paper"
          >
            <CloseIcon aria-hidden className="h-4 w-4" />
          </button>
          <div className="mt-5 flex items-center gap-2">
            <Shelf count={steps.length} at={at} />
            <span className="flex-1" />
            {at > 0 && (
              <button
                type="button"
                onClick={() => go(-1)}
                className="btn h-10 bg-ink/10 px-4 hover:bg-ink/20"
              >
                Back
              </button>
            )}
            <button
              ref={next}
              type="button"
              onClick={() => go(1)}
              className="btn btn-primary h-10 min-w-20 px-4"
            >
              {isLast ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** Mounted once: the tour that is on, if any */
export default function Tour() {
  const tour = touring.use();
  return tour && <Player key={tour.id} tour={tour} />;
}
