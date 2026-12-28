import { ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Cover from '../ui/Cover';
import { say } from '../ui/Toast';
import useReadOn from '../useReadOn';
import { nextChapter, seasonBeside } from '../../lib/leftOff';
import { useLoad } from '../../lib/load';
import { getRelated } from '../../lib/related';
import { findRelated } from '../../sources/findRelated';
import { nameOfSource } from '../../sources/find';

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
 * season after it, and its manga from where the anime ends.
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
  const navigate = useNavigate();
  const readOn = useReadOn(id, count);
  const [finding, setFinding] = useState(false);
  const { data } = useLoad(`relations:${id}`, async () => ({
    work: await getRelated(id),
  }));
  const after = data?.work && seasonBeside(data.work, 'SEQUEL');
  const sequel = after && !after.upcoming ? after : null;
  const { end } = readOn;
  if (!sequel && !end) return null;

  const openSequel = async () => {
    if (!sequel || finding) return;
    setFinding(true);
    try {
      const { to } = await findRelated(source, sequel);
      if (to) navigate(to, { replace: true });
      else say(`${nameOfSource(source)} doesn’t have it`);
    } catch (error) {
      console.error(error);
      say(`${nameOfSource(source)} can’t be reached right now`);
    } finally {
      setFinding(false);
    }
  };

  return (
    <section
      aria-label="What to go on with"
      className="rise-in w-[460px] rounded-xl border border-line bg-paper p-4 shadow-[0_16px_40px_rgb(0_0_0/0.6)]"
    >
      <ul className="space-y-4">
        {sequel && (
          <Choice
            above="Next season"
            title={sequel.english || sequel.romaji}
            coverURL={sequel.coverURL}
          >
            <button
              type="button"
              disabled={finding}
              onClick={openSequel}
              className="btn btn-primary h-9 px-3.5 text-sm"
            >
              {finding ? 'Looking' : 'Open'}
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
