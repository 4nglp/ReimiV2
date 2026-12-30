import { ReactNode, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Cover from './ui/Cover';
import Dialog from './ui/Dialog';
import { say, sayUndo } from './ui/Toast';
import { useGoing } from '../lib/continue';
import { useLoad } from '../lib/load';
import { Plan, isAnimeKey, moveTitle, planMove } from '../lib/move';
import createSignal from '../lib/signal';
import { SeriesItem, downloads, favorites, library } from '../lib/store';
import { chapterLabel, episodeLabel, safeDecode } from '../lib/text';
import { episodeOf } from '../lib/watching';
import { FoundTitle, nameOfSource as knownName } from '../sources/find';
import {
  getOld,
  getSide,
  lookOn,
  namesOf,
  othersThan,
  searchOn,
} from '../sources/move';

type Subject = Pick<SeriesItem, 'title' | 'posterURL' | 'path'>;

/** A source that is gone has no name here any more. */
const nameOfSource = (source: string) => knownName(source) ?? source;

const subject = createSignal<Subject | null>(null);

/** Opens the window, from anywhere */
export const moveElsewhere = (of: Subject) => subject.set(of);

/** For a page that can't be loaded: moves what was kept of its title, if any */
export function useMoveFrom(path: string) {
  const isIt = (item: { path: string }) =>
    safeDecode(item.path) === safeDecode(path);
  const hearts = favorites.use();
  const kept = library.use();
  const going = useGoing();
  const item =
    kept.find(isIt) ??
    hearts.find(isIt) ??
    going
      .map(({ title, coverURL, about }) => ({
        title,
        posterURL: coverURL,
        path: about,
      }))
      .find(isIt);
  return item && (() => moveElsewhere(item));
}

const sourceOf = (path: string) => path.split('/')[1];

function Results({
  source,
  of,
  query,
  onPick,
}: {
  source: string;
  of: Subject;
  /** Typed; without it the title's own names are looked for */
  query: string;
  onPick: (found: FoundTitle) => void;
}) {
  const names = namesOf(of.path, of.title);
  const { data, error, retry } = useLoad(
    `move:${source}:${query || names.join('/')}`,
    () => (query ? searchOn(source, query) : lookOn(source, names)),
  );
  if (error) {
    return (
      <p className="flex items-center gap-4 text-sm text-muted">
        It can’t be reached right now.
        <button
          type="button"
          onClick={retry}
          className="font-medium text-ink underline-offset-4 hover:underline"
        >
          Try again
        </button>
      </p>
    );
  }
  if (data && !data.length) {
    return (
      <p className="text-sm text-muted">
        Nothing by this name. Try another of its names.
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-6 gap-3">
      {!data &&
        [1, 2, 3].map((i) => (
          <li key={i} aria-hidden className="skeleton aspect-[2/3]" />
        ))}
      {data?.map((found) => (
        <li key={found.to}>
          <button
            type="button"
            title={found.title}
            onClick={() => onPick(found)}
            className="group block w-full text-start"
          >
            <span className="relative block">
              <Cover
                src={found.posterURL}
                title={found.title}
                className="aspect-[2/3] w-full !rounded-lg"
              />
              <span
                aria-hidden
                className="absolute inset-0 rounded-lg ring-ink transition-shadow duration-150 group-hover:ring-2"
              />
            </span>
            <bdi className="mt-1.5 line-clamp-2 text-xs leading-[18px]">
              {found.title}
            </bdi>
            {found.note && (
              <bdi className="block truncate text-xs text-muted">
                {found.note}
              </bdi>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-6 border-b border-line py-3 last:border-0">
      <dt className="w-32 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}

function Shown({
  title,
  src,
  source,
}: {
  title: string;
  src: string;
  source: string;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-4">
      <Cover
        src={src}
        title={title}
        eager
        className="aspect-[2/3] w-16 shrink-0 !rounded-lg"
      />
      <div className="min-w-0">
        <p className="text-sm text-muted">{source}</p>
        <bdi className="line-clamp-2 font-semibold leading-6">{title}</bdi>
      </div>
    </div>
  );
}

const partLabel = (
  plan: Plan,
  { path, title }: { path: string; title: string },
) => {
  if (!isAnimeKey(plan.to.key)) return chapterLabel(title);
  return /movies\//.test(plan.to.key)
    ? 'The movie'
    : episodeLabel(title) || episodeOf(path);
};

/** What it goes on with there */
function goesOnWith(plan: Plan) {
  const { place, to } = plan;
  if (!place) return 'The beginning';
  const at = to.parts.findIndex(({ path }) => path === place.path);
  const part = place.finished ? to.parts[at + 1] : to.parts[at];
  return part ? partLabel(plan, part) : 'Nothing, you are caught up';
}

const count = (number: number, one: string) =>
  `${number} ${number === 1 ? one : `${one}s`}`;

function Preview({
  of,
  found,
  onBack,
  onMove,
}: {
  of: Subject;
  found: FoundTitle;
  onBack: () => void;
  onMove: (plan: Plan) => void;
}) {
  const [season, setSeason] = useState<string>();
  const { data, error, retry } = useLoad(
    `move:${of.path} ${found.to} ${season ?? ''}`,
    async () => {
      const [old, side] = await Promise.all([
        getOld(of.path),
        getSide(found.to, of.title, season),
      ]);
      return { old, side };
    },
  );
  // It may have been read on meanwhile.
  const plan = data && planMove(data.old, data.side);
  const from = nameOfSource(sourceOf(of.path));
  const to = nameOfSource(sourceOf(found.to));
  const anime = !!plan && isAnimeKey(plan.to.key);
  const one = anime ? 'episode' : 'chapter';
  const saved = plan && downloads.get()[plan.from.key];
  const nothing =
    plan && !plan.kept && !plan.hearted && !plan.place && !plan.done.length;

  return (
    <>
      <div className="flex gap-6">
        <Shown title={of.title} src={of.posterURL} source={`From ${from}`} />
        <Shown title={found.title} src={found.posterURL} source={`To ${to}`} />
      </div>

      {data?.side.seasons && (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm text-muted">
            {to} has several seasons under one title. Which one is it?
          </legend>
          <div className="flex flex-wrap gap-2">
            {data.side.seasons.map(({ path, label }) => (
              <button
                key={path}
                type="button"
                aria-pressed={path === data.side.season}
                onClick={() => setSeason(path)}
                className={`btn h-9 px-3.5 text-sm ${path === data.side.season ? 'btn-primary' : 'btn-quiet'}`}
              >
                <bdi>{label}</bdi>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-5 min-h-[196px] rounded-xl bg-ink/5 px-5 py-2 text-[15px] leading-6">
        {error && (
          <div className="py-3">
            <p className="text-muted">
              {to} can’t be reached right now, so nothing was changed.
            </p>
            <button
              type="button"
              onClick={retry}
              className="btn btn-quiet mt-3"
            >
              Try again
            </button>
          </div>
        )}
        {!plan && !error && (
          <p role="status" className="py-3 text-muted">
            Comparing both
          </p>
        )}
        {plan && (
          <dl>
            {(plan.done.length > 0 || plan.place) && (
              <>
                <Fact label={anime ? 'Watched' : 'Read'}>
                  {plan.done.length
                    ? count(plan.done.length, one)
                    : `No whole ${one} yet`}
                  {plan.guessed &&
                    `. ${from} can’t be reached, so everything before the last chapter you opened counts as read.`}
                </Fact>
                <Fact label="Goes on with">
                  <bdi>{goesOnWith(plan)}</bdi>
                </Fact>
              </>
            )}
            {plan.left > 0 && (
              <Fact label="Stays behind">
                {count(plan.left, one)} {to} doesn’t have.{' '}
                {plan.left === 1 ? 'It stays' : 'They stay'} marked on {from}.
              </Fact>
            )}
            {plan.kept && (
              <Fact label="Library">
                {plan.categories.length ? (
                  <>
                    In <bdi>{plan.categories.join(', ')}</bdi>
                  </>
                ) : (
                  'Takes its place there'
                )}
              </Fact>
            )}
            {(plan.hearted || plan.poster) && (
              <Fact label="Also">
                {[
                  plan.hearted && 'Its heart',
                  plan.poster && 'the poster you chose',
                ]
                  .filter(Boolean)
                  .join(' and ')
                  .replace(/^the/, 'The')}
              </Fact>
            )}
            {saved && (
              <Fact label="Downloads">
                {count(Object.keys(saved.chapters).length, 'chapter')} stay as
                they are, from {from}
              </Fact>
            )}
            {nothing && (
              <p className="py-3 text-muted">
                There is nothing to take along: it isn’t in your library or
                favorites, and you haven’t started it.
              </p>
            )}
          </dl>
        )}
      </div>

      <div className="mt-5 flex justify-end gap-3">
        <button
          type="button"
          onClick={onBack}
          className="btn bg-ink/10 hover:bg-ink/20"
        >
          Back
        </button>
        <button
          type="button"
          data-tour="move-it"
          disabled={!plan || nothing}
          onClick={() => plan && onMove(plan)}
          className="btn btn-primary min-w-40 disabled:opacity-40"
        >
          Move to {to}
        </button>
      </div>
    </>
  );
}

function Form({ of, onDone }: { of: Subject; onDone: () => void }) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FoundTitle | null>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 400);
    return () => clearTimeout(timer);
  }, [text]);

  const move = (plan: Plan) => {
    try {
      const undo = moveTitle(plan);
      sayUndo(`Moved to ${nameOfSource(sourceOf(plan.to.path))}`, undo);
      // On its old page there is nothing left of it.
      if (plan.from.paths.includes(safeDecode(pathname))) {
        navigate(found!.to, { replace: true });
      }
    } catch (error) {
      console.error(error);
      say('It couldn’t be moved');
    }
    onDone();
  };

  if (found) {
    return (
      <Preview
        of={of}
        found={found}
        onBack={() => setFound(null)}
        onMove={move}
      />
    );
  }
  return (
    <>
      <p className="mb-4 leading-6 text-muted">
        Pick <bdi className="text-ink">{of.title}</bdi> on another source. You
        see what comes along before anything is changed.
      </p>
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Search by another name"
        placeholder="Search by another name"
        spellCheck={false}
        className="field h-11 w-full px-4"
      />
      <div className="h-[min(420px,50vh)] overflow-y-auto overscroll-contain px-0.5 [scrollbar-gutter:stable]">
        {othersThan(sourceOf(of.path)).map(({ id, name, language }) => (
          <section key={id} className="mt-6">
            <h3 className="mb-3 font-semibold">
              {name}{' '}
              <span className="ms-1 text-sm font-normal text-muted">
                {language}
              </span>
            </h3>
            <Results source={id} of={of} query={query} onPick={setFound} />
          </section>
        ))}
      </div>
    </>
  );
}

const close = () => subject.set(null);

/** Mounted once, in `App`; `moveElsewhere` opens it */
export default function MoveDialog() {
  const wanted = subject.use();
  // It stays while it fades out, and each one starts afresh.
  const [shown, setShown] = useState<Subject | null>(null);
  const times = useRef(0);
  useEffect(() => {
    if (!wanted) return;
    times.current += 1;
    setShown(wanted);
  }, [wanted]);

  if (!shown) return null;
  return (
    <Dialog
      key={times.current}
      open={wanted === shown}
      onClose={close}
      title="Move to another source"
      wide
    >
      <Form of={shown} onDone={close} />
    </Dialog>
  );
}
