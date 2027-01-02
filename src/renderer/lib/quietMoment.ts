import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { pageKind, touring } from './guide';
import { invited } from './store';
import { welcome } from './welcome';

/** Soon after the app has opened, not in the middle of it */
const WAIT = 1200;

/**
 * Runs it once nothing else is over the page, and nobody watches or reads: for
 * windows that open by themselves. They come one after another.
 */
export default function useQuietMoment(wanted: boolean, run: () => void) {
  const kind = pageKind(useLocation().pathname);
  // Each has to be asked every time, whatever the others say.
  const isWelcome = !!welcome.use();
  const isTouring = !!touring.use();
  const isInvited = invited.use();
  const isFree =
    !isWelcome &&
    !isTouring &&
    !isInvited &&
    !['reader', 'player', 'none'].includes(kind);
  const latest = useRef(run);
  latest.current = run;

  useEffect(() => {
    if (!wanted || !isFree) return undefined;
    const timer = setInterval(() => {
      // A window that is open already goes first, and so does the opening.
      if (document.querySelector('#splash, dialog[open], [role=menu]')) return;
      clearInterval(timer);
      latest.current();
    }, WAIT);
    return () => clearInterval(timer);
  }, [wanted, isFree]);
}
