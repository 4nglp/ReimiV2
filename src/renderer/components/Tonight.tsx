import { useState } from 'react';
import { Link } from 'react-router-dom';
import Cover from './ui/Cover';
import Dialog from './ui/Dialog';
import Segmented from './ui/Segmented';
import { Going, kindOf, useCovers, usePlaces } from '../lib/continue';
import { online, opensOffline } from '../lib/online';
import { Release, SeriesItem, library, releases } from '../lib/store';
import { safeDecode } from '../lib/text';
import { Candidate, USUAL, lengthOf, partsOf, suggest } from '../lib/tonight';

const TIMES = [
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hour' },
  { value: 120, label: '2 hours' },
  { value: 180, label: '3 hours' },
];
const AT_ONCE = 4;

/** "Chapter 12.5" -> 12.5 */
const numberIn = (label = '') => {
  const number = label.match(/^(?:Chapter |Episode )?(\d+(?:\.\d+)?)\b/)?.[1];
  return number === undefined ? undefined : Number(number);
};

function candidateOf(
  item: SeriesItem,
  place?: Going,
  release?: Release,
): Candidate {
  const kind = kindOf(item);
  const movie = item.path.includes('/movies/');
  const usual = movie
    ? USUAL.movie
    : USUAL[kind === 'anime' ? 'episode' : kind];
  const known = [numberIn(place?.newest), release?.newest].filter(
    (number) => number !== undefined,
  );
  return {
    path: item.path,
    kind,
    movie,
    started: !!place,
    each: place?.each || usual,
    share: place?.share ?? 0,
    from: numberIn(place?.label),
    newest: known.length ? Math.max(...known) : undefined,
    updatedAt: place?.updatedAt ?? 0,
  };
}

function Suggestions() {
  const [time, setTime] = useState(60);
  const [page, setPage] = useState(0);
  const items = library.use();
  const newest = releases.use();
  const placeOf = usePlaces();
  const coverOf = useCovers();
  const isOnline = online.use();

  const all = new Map(
    items
      .map((item) => ({ item, place: placeOf(item) }))
      .filter(
        ({ item, place }) =>
          !place?.caughtUp &&
          (isOnline || opensOffline(place?.to ?? item.path)),
      )
      .map(({ item, place }) => [
        item.path,
        {
          item,
          place,
          about: candidateOf(item, place, newest[safeDecode(item.path)]),
        },
      ]),
  );
  const fits = suggest(
    [...all.values()].map(({ about }) => about),
    time,
  );
  const pages = Math.ceil(fits.length / AT_ONCE);
  const at = pages ? page % pages : 0;
  const shown = fits.slice(at * AT_ONCE, (at + 1) * AT_ONCE);
  const guessed = shown.some(({ path }) => !all.get(path)!.place);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3" data-tour="time">
        <Segmented
          label="How long you have"
          value={time}
          onChange={(value) => {
            setTime(value);
            setPage(0);
          }}
          options={TIMES}
        />
        {pages > 1 && (
          <button
            type="button"
            className="btn btn-quiet ms-auto"
            onClick={() => setPage(at + 1)}
          >
            Show others
          </button>
        )}
      </div>
      {/* As high with fewer, so that nothing below moves */}
      <ul className="mt-5 min-h-[432px]">
        {shown.map(({ path, count, minutes, all: last }) => {
          const { item, place, about } = all.get(path)!;
          const verb = about.kind === 'anime' ? 'Watch' : 'Read';
          return (
            <li
              key={path}
              className="flex h-[108px] items-center gap-4 border-b border-line last:border-0"
            >
              <Cover
                src={coverOf(item)}
                title=""
                eager
                className="h-[84px] w-14 !rounded-md"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  <bdi>{item.title}</bdi>
                </p>
                <p className="mt-0.5 text-[15px] tabular-nums text-ink/85">
                  {partsOf(about, count)}, about {lengthOf(minutes)}
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  {!place && 'Not started yet'}
                  {place && last && 'Then you’re caught up'}
                </p>
              </div>
              <Link
                to={place?.to ?? path}
                state={place?.opening}
                aria-label={`${place ? verb : 'Open'} ${item.title}`}
                className={`btn min-w-24 ${place ? 'btn-primary' : 'bg-ink/10 hover:bg-ink/20'}`}
              >
                {place ? verb : 'Open'}
              </Link>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="py-8 text-muted">
            {all.size
              ? 'Nothing in your library is that short. Try a longer time.'
              : 'You’re caught up with everything in your library.'}
          </li>
        )}
      </ul>
      <p className="mt-2 min-h-5 text-sm text-muted">
        {guessed && 'How long the ones you haven’t started take is a guess.'}
      </p>
    </>
  );
}

/** Says what of the library can be watched or read in the time there is */
export default function Tonight() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-tour="tonight"
        aria-haspopup="dialog"
        className="btn btn-quiet ms-auto"
        onClick={() => setOpen(true)}
      >
        What fits tonight?
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="What fits tonight?"
        wide
      >
        {open && <Suggestions />}
      </Dialog>
    </>
  );
}
