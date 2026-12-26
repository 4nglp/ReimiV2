import { useEffect, useState } from 'react';

const HIDE_AFTER = 2000;

/**
 * The class that hides the pointer once it has rested, for the reader and the
 * player. `needed` keeps it, while there is something open to pick from.
 */
export default function useIdleCursor(needed: boolean) {
  const [resting, setResting] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let at = '';
    const wake = () => {
      setResting(false);
      clearTimeout(timer);
      timer = setTimeout(() => setResting(true), HIDE_AFTER);
    };
    const onMove = (e: MouseEvent) => {
      // One is also sent when the page moves under a pointer that rests.
      const now = `${e.screenX} ${e.screenY}`;
      if (now === at) return;
      at = now;
      wake();
    };
    // It may never be moved after opening the page.
    wake();
    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('mousedown', wake, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('mousedown', wake, true);
    };
  }, []);

  return resting && !needed ? 'no-cursor' : '';
}
