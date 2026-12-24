import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { safeDecode } from './text';

/** The addresses of the pages in history, by key, and the one before this */
const addresses = new Map<string, string>();
let before = '';

const plain = (path: string) => safeDecode(path).replace(/\/$/, '');

/**
 * Whether there is a page to go back or forward to, which the router doesn't
 * say. Call it once, where it stays mounted.
 */
export function useTrail(paused: boolean) {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  const navigate = useNavigate();
  const trail = useRef<{ keys: string[]; at: number }>({ keys: [], at: -1 });

  const { keys, at } = trail.current;
  if (keys[at] !== key) {
    const known = keys.indexOf(key);
    if (type === 'POP' && known >= 0) trail.current.at = known;
    else if (type === 'REPLACE') keys[at] = key;
    else trail.current = { keys: [...keys.slice(0, at + 1), key], at: at + 1 };
  }
  addresses.set(key, pathname);
  before = addresses.get(trail.current.keys[trail.current.at - 1]) ?? '';
  const back = trail.current.at > 0;
  const forward = trail.current.at < trail.current.keys.length - 1;

  useEffect(() => {
    if (paused) return undefined;
    const go = (step: 1 | -1) => {
      if (step === 1 ? forward : back) navigate(step);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!e.altKey || !step) return;
      e.preventDefault();
      go(step as 1 | -1);
    };
    // The buttons on the side of a mouse
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 3) go(-1);
      if (e.button === 4) go(1);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [paused, back, forward, navigate]);

  return { back, forward };
}

/**
 * Leaves the reader or the player for a series' page. If that is the page they
 * were opened from it goes back, so it isn't in history twice and stays where
 * it was scrolled to.
 */
export function useGoToSeries() {
  const navigate = useNavigate();
  return useCallback(
    (path: string) => {
      if (plain(before) === plain(path)) navigate(-1);
      else navigate(path, { replace: true });
    },
    [navigate],
  );
}
