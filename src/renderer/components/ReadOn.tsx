import useReadOn from './useReadOn';
import { nextChapter } from '../lib/leftOff';

/**
 * From an anime on to its manga, at the chapter it ends at. Once all of it is
 * watched it is the main thing to do there, before that it is offered beside.
 */
export default function ReadOn({
  readOn: { end, busy, open },
  main = false,
}: {
  readOn: ReturnType<typeof useReadOn>;
  main?: boolean;
}) {
  if (!end) return null;
  const chapter = nextChapter(end);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => open()}
      title="Where the anime ends, according to MangaUpdates"
      className={`btn ${main ? 'btn-primary' : 'btn-quiet mt-8 w-full'}`}
    >
      {busy ? 'Opening the manga' : `Read on from chapter ${chapter}`}
    </button>
  );
}
