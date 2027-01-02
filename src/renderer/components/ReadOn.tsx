import useReadOn from './useReadOn';
import { nextChapter } from '../lib/leftOff';

/**
 * From an anime on to its manga, at the chapter it ends at. Once all of it is
 * watched it is the main thing to do there, unless there is another season;
 * before that it is offered at the side.
 */
export default function ReadOn({
  readOn: { end, busy, open },
  main = false,
  second = false,
}: {
  readOn: ReturnType<typeof useReadOn>;
  main?: boolean;
  /** Beside the next season */
  second?: boolean;
}) {
  if (!end) return null;
  const chapter = nextChapter(end);
  let look = 'btn-quiet mt-8 w-full';
  if (main) look = second ? 'btn-quiet' : 'btn-primary';
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => open()}
      title="Where the anime ends, according to MangaUpdates"
      className={`btn ${look}`}
    >
      {busy ? 'Opening the manga' : `Read on from chapter ${chapter}`}
    </button>
  );
}
