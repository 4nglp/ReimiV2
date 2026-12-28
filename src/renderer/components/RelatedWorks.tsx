import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Cover from './ui/Cover';
import { say } from './ui/Toast';
import { useLoad } from '../lib/load';
import { Related, getRelated, noteOf, relationName } from '../lib/related';
import { searchTermOf } from '../lib/profile';
import { findRelated, placesFor } from '../sources/findRelated';
import { nameOfSource } from '../sources/find';

/** Before "Show all" */
const SHOWN = 4;

const ROW =
  'group flex w-full items-center gap-3.5 rounded-lg p-2 text-start transition-colors duration-150 hover:bg-surface';

function Text({ work, note }: { work: Related; note: string }) {
  const title = work.english || work.romaji;
  return (
    <>
      <Cover
        src={work.coverURL}
        title=""
        className="h-[72px] w-12 shrink-0 !rounded"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted">{relationName(work)}</span>
        <bdi className="line-clamp-2 font-medium leading-5">{title}</bdi>
        <span className="mt-0.5 block text-sm text-muted">{note}</span>
      </span>
    </>
  );
}

/**
 * The seasons before and after a title, what it was made from and what was
 * made from it. A click looks for it on the source one is on.
 */
export default function RelatedWorks({
  id,
  source,
}: {
  /** Its number on AniList */
  id: number;
  source: string;
}) {
  const navigate = useNavigate();
  const [all, setAll] = useState(false);
  const [finding, setFinding] = useState<number | null>(null);
  const { data } = useLoad(`relations:${id}`, async () => ({
    work: await getRelated(id),
  }));
  const works = data?.work?.related ?? [];
  // An extra: without an answer there is nothing to say about it.
  if (!works.length) return null;

  const open = async (work: Related) => {
    if (finding) return;
    setFinding(work.id);
    const title = work.english || work.romaji;
    const names = placesFor(source, work).map(nameOfSource);
    try {
      const { to } = await findRelated(source, work);
      if (to) navigate(to);
      else {
        say(
          names.length === 1
            ? `${names[0]} doesn’t have ${title}`
            : `No source has ${title}`,
          {
            label: 'Search everywhere',
            run: () =>
              navigate(
                `/search?q=${encodeURIComponent(searchTermOf(work.romaji))}`,
              ),
          },
        );
      }
    } catch (error) {
      console.error(error);
      say(`${names.join(' and ')} can’t be reached right now`);
    } finally {
      setFinding(null);
    }
  };

  return (
    <section data-tour="related" aria-label="Related" className="mt-10">
      <h2 className="mb-2 text-lg font-bold">Related</h2>
      <ul className="-mx-2">
        {(all ? works : works.slice(0, SHOWN)).map((work) => (
          <li key={`${work.relation}${work.id}`}>
            {work.upcoming ? (
              // Nowhere to be watched or read yet
              <a
                href={`https://anilist.co/${work.type.toLowerCase()}/${work.id}`}
                target="_blank"
                rel="noreferrer"
                className={ROW}
              >
                <Text work={work} note={noteOf(work)} />
              </a>
            ) : (
              <button type="button" onClick={() => open(work)} className={ROW}>
                <Text
                  work={work}
                  note={
                    finding === work.id
                      ? `Looking on ${nameOfSource(placesFor(source, work)[0])}`
                      : noteOf(work)
                  }
                />
              </button>
            )}
          </li>
        ))}
      </ul>
      {works.length > SHOWN && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="mt-2 rounded-sm text-sm font-semibold underline decoration-control underline-offset-4 transition-colors hover:decoration-ink"
        >
          {all ? 'Show less' : `Show all ${works.length}`}
        </button>
      )}
    </section>
  );
}
