import { ReactNode } from 'react';
import Cover from '../ui/Cover';
import useReadOn from '../useReadOn';
import useSequel from '../useSequel';
import { nextChapter } from '../../lib/leftOff';

function Choice({
  above,
  title,
  coverURL,
  children,
}: {
  above: string;
  title: string;
  coverURL: string;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-4">
      <Cover
        src={coverURL}
        title=""
        eager
        className="h-24 w-16 shrink-0 !rounded-md"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">{above}</p>
        <p className="font-semibold leading-6">
          <bdi className="line-clamp-2">{title}</bdi>
        </p>
      </div>
      {children}
    </li>
  );
}

/**
 * Offered over the credits of a season's last episode, or of a movie: the
 * season or film after it, and its manga from where the anime ends.
 */
export default function WhatNext({
  id,
  count,
  source,
  onDismiss,
}: {
  /** Of the season on AniList */
  id: number;
  /** How many episodes the site has of it */
  count: number;
  source: string;
  onDismiss: () => void;
}) {
  const readOn = useReadOn(id, count);
  const { sequel, busy, open } = useSequel(id, source);
  const { end } = readOn;
  if (!sequel && !end) return null;

  return (
    <section
      aria-label="What to go on with"
      className="rise-in w-[460px] rounded-xl border border-line bg-paper p-4 shadow-[0_16px_40px_rgb(0_0_0/0.6)]"
    >
      <ul className="space-y-4">
        {sequel && (
          <Choice
            above={sequel.format === 'MOVIE' ? 'Next movie' : 'Next season'}
            title={sequel.english || sequel.romaji}
            coverURL={sequel.coverURL}
          >
            <button
              type="button"
              disabled={busy}
              onClick={() => open(true)}
              className="btn btn-primary h-9 px-3.5 text-sm"
            >
              {busy ? 'Looking' : 'Open'}
            </button>
          </Choice>
        )}
        {end && (
          <Choice
            above={`The manga, from chapter ${nextChapter(end)}`}
            title={end.manga.english || end.manga.romaji}
            coverURL={end.manga.coverURL}
          >
            <button
              type="button"
              disabled={readOn.busy}
              onClick={() => readOn.open(true)}
              className={`btn ${sequel ? 'btn-quiet' : 'btn-primary'} h-9 px-3.5 text-sm`}
            >
              {readOn.busy ? 'Looking' : 'Read'}
            </button>
          </Choice>
        )}
      </ul>
      <button
        type="button"
        onClick={onDismiss}
        className="btn btn-quiet mt-4 h-9 w-full text-sm"
      >
        Not now
      </button>
    </section>
  );
}
