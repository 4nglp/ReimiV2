import { useEffect } from 'react';
import { useLocation, useMatch } from 'react-router-dom';
import { Playing, mini } from '../../lib/mini';
import Mp4 from '../../pages/animerco/Mp4';
import { Opening } from '../../types';

/**
 * Mounted once, beside the pages: the player fills the window at its own
 * address, and what is in `mini` stays in a corner of all the others. It is one
 * and the same, so the video goes on as if nothing had happened.
 */
export default function PlayerHost() {
  const { key, state, pathname } = useLocation();
  const movie = useMatch('/es/movies/:t');
  const episode = useMatch('/es/:t');
  const small = mini.use();
  const t = movie?.params.t ?? episode?.params.t;
  const isOpen = t !== undefined;

  // Opening it, or something else, takes it out of the corner.
  useEffect(() => {
    if (isOpen) mini.set(null);
  }, [isOpen, key]);

  // Nobody reads and watches at once, and the reader may fill the screen.
  const isReader = pathname.split('/')[2] === 'read';
  useEffect(() => {
    if (isReader) mini.set(null);
  }, [isReader]);

  const playing: Playing | null = isOpen
    ? { t, movie: !!movie, opening: state as Opening | null }
    : small;
  if (!playing) return null;
  return (
    <Mp4
      key={playing.movie ? 'movie' : 'episode'}
      t={playing.t}
      movie={playing.movie}
      opening={playing.opening}
      small={!isOpen}
    />
  );
}
