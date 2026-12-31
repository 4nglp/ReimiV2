import { useEffect, useMemo, useRef, useState } from 'react';
import Picker from './settings/Picker';
import Cover from './ui/Cover';
import Dialog from './ui/Dialog';
import Switch from './ui/Switch';
import { say, sayUndo } from './ui/Toast';
import {
  Entry,
  Group,
  addAll,
  getLists,
  groups,
  isKept,
  nameOfGroup,
  oncePerPage,
} from '../lib/bringIn';
import type { Kind } from '../lib/continue';
import { useLoad } from '../lib/load';
import createSignal from '../lib/signal';
import { account, library, prefs } from '../lib/store';
import { countSeries, safeDecode } from '../lib/text';
import { Answer, lookForAll, sourcesFor } from '../sources/bringIn';
import { nameOfSource } from '../sources/find';

const isOpen = createSignal(false);

/** Opens the window, from anywhere; only for those logged in to AniList */
export const bringInLists = () => isOpen.set(true);

const KINDS: { kind: Kind; name: string }[] = [
  { kind: 'anime', name: 'Anime' },
  { kind: 'manga', name: 'Manga' },
  { kind: 'novels', name: 'Novels' },
];

type Choice = {
  entries: Entry[];
  prefer: Record<Kind, string>;
  sorted: boolean;
};

function Choose({
  all,
  onLook,
}: {
  all: Entry[];
  onLook: (choice: Choice) => void;
}) {
  const kept = library.use();
  const { catchUp } = prefs.use();
  const left = useMemo(
    () => all.filter((entry) => !isKept(entry, kept)),
    [all, kept],
  );
  // Those are the ones to go on with; the others can be hundreds.
  const [picked, setPicked] = useState<Group[]>(['going', 'paused', 'planned']);
  const [prefer, setPrefer] = useState<Record<Kind, string>>(() => ({
    anime: sourcesFor('anime')[0].id,
    manga: sourcesFor('manga')[0].id,
    novels: sourcesFor('novels')[0].id,
  }));
  const [sorted, setSorted] = useState(false);
  const entries = left.filter(({ group }) => picked.includes(group));
  const known = all.length - left.length;

  if (!left.length) {
    return (
      <p className="pb-2 leading-7 text-muted">
        {all.length
          ? 'Everything on your lists is in your library already.'
          : 'Your lists on AniList are empty.'}
      </p>
    );
  }
  return (
    <>
      <p className="leading-7 text-muted">
        Reimi looks for the titles of your lists on your sources. You see what
        was found before anything is added.
        {known > 0 && ` ${known} are in your library already.`}
      </p>
      <ul aria-label="Lists" className="mt-4 divide-y divide-line">
        {groups.map(({ id, name }) => {
          const count = left.filter(({ group }) => group === id).length;
          return (
            count > 0 && (
              <li key={id} className="flex h-14 items-center gap-3">
                <span className="font-medium">{name}</span>
                <span className="tabular-nums text-muted">{count}</span>
                <span className="ms-auto flex">
                  <Switch
                    label={name}
                    on={picked.includes(id)}
                    onChange={(on) =>
                      setPicked((now) =>
                        on ? [...now, id] : now.filter((one) => one !== id),
                      )
                    }
                  />
                </span>
              </li>
            )
          );
        })}
      </ul>
      <h3 className="mt-6 font-semibold">Where to look first</h3>
      <p className="mt-1 text-sm leading-6 text-muted">
        What isn’t there is looked for on your other sources.
      </p>
      <ul className="mt-2 divide-y divide-line">
        {KINDS.filter(({ kind }) =>
          entries.some((entry) => entry.kind === kind),
        ).map(({ kind, name }) => (
          <li key={kind} className="flex h-16 items-center justify-between">
            {name}
            <Picker
              label={`${name} first on`}
              value={prefer[kind]}
              options={sourcesFor(kind).map((source) => ({
                value: source.id,
                label: source.name,
              }))}
              onChange={(id) => setPrefer((now) => ({ ...now, [kind]: id }))}
            />
          </li>
        ))}
        <li className="flex min-h-16 items-center justify-between gap-6 py-3">
          <span>
            Make a category of each list
            <span className="block text-sm text-muted">
              Such as Planned and Finished
            </span>
          </span>
          <Switch
            label="Make a category of each list"
            on={sorted}
            onChange={setSorted}
          />
        </li>
      </ul>
      {!catchUp && (
        <p className="mt-3 text-sm leading-6 text-muted">
          “Continue from AniList” is off in Settings, so what you read and
          watched isn’t marked.
        </p>
      )}
      <div className="mt-6 flex justify-end">
        <button
          type="button"
          disabled={!entries.length}
          onClick={() => onLook({ entries, prefer, sorted })}
          className="btn btn-primary min-w-40 disabled:opacity-40"
        >
          {entries.length
            ? `Look for ${countSeries(entries.length)}`
            : 'Choose a list'}
        </button>
      </div>
    </>
  );
}

function Results({
  choice,
  onBack,
  onDone,
}: {
  choice: Choice;
  onBack: () => void;
  onDone: () => void;
}) {
  const { entries, prefer, sorted } = choice;
  const [answers, setAnswers] = useState<Map<number, Answer>>(new Map());
  const [off, setOff] = useState<Set<number>>(new Set());
  const [done, setDone] = useState(false);
  const [round, setRound] = useState(entries);
  const stop = useRef<AbortController>();
  const kept = library.use();

  useEffect(() => {
    const control = new AbortController();
    stop.current = control;
    setDone(false);
    lookForAll(
      round,
      prefer,
      (entry, answer) =>
        setAnswers((now) => new Map(now).set(entry.id, answer)),
      control.signal,
    )
      .catch(console.error)
      .then(() => stop.current === control && setDone(true))
      .catch(console.error);
    return () => control.abort();
  }, [round, prefer]);

  const all = entries.flatMap((entry) => {
    const place = answers.get(entry.id);
    return place ? [{ entry, place }] : [];
  });
  const paths = new Set(kept.map(({ path }) => safeDecode(path)));
  const found = oncePerPage(all).filter(
    ({ place }) => !paths.has(safeDecode(place.path)),
  );
  const wanted = found.filter(({ entry }) => !off.has(entry.id));
  const missing = entries.filter(({ id }) => answers.get(id) === null);
  const failed = entries.filter(
    ({ id }) => answers.has(id) && answers.get(id) === undefined,
  );
  // Found, but not where they were looked for first, as that didn't answer
  const instead = found.filter(({ place }) => place.insteadOf);
  const silent = [
    ...new Set(instead.map(({ place }) => nameOfSource(place.insteadOf!))),
  ].join(' and ');
  // Several seasons can be one title, and some are here by another name.
  const same = all.length - found.length;

  const add = () => {
    stop.current?.abort();
    try {
      const { count, undo } = addAll(wanted, sorted);
      sayUndo(`Added ${countSeries(count)}`, undo);
    } catch (error) {
      console.error(error);
      say('They couldn’t be added');
    }
    onDone();
  };

  return (
    <>
      <div className="flex items-baseline justify-between gap-4">
        <p role="status" className="leading-7 text-muted">
          {done
            ? `Found ${all.length} of ${entries.length}.`
            : `Looking, ${answers.size} of ${entries.length}`}
          {same > 0 &&
            ` ${same} of them belong to a title you have or see here.`}
        </p>
        {found.length > 1 && (
          <button
            type="button"
            onClick={() =>
              setOff(
                wanted.length
                  ? new Set(found.map(({ entry }) => entry.id))
                  : new Set(),
              )
            }
            className="shrink-0 text-sm font-medium underline-offset-4 hover:underline"
          >
            {wanted.length ? 'Choose none' : 'Choose all'}
          </button>
        )}
      </div>
      <div
        aria-hidden
        className={`mt-2 h-0.5 bg-line transition-opacity duration-200 ${done ? 'opacity-0' : ''}`}
      >
        <div
          className="h-full origin-left bg-ink transition-transform duration-300 ease-out"
          style={{ transform: `scaleX(${answers.size / entries.length})` }}
        />
      </div>

      {done && instead.length > 0 && (
        <div className="mt-3 flex items-center justify-between gap-6 rounded-lg bg-ink/5 px-4 py-3">
          <p className="text-sm leading-6">
            {silent} didn’t answer, so {countSeries(instead.length)} would come
            from another source.
          </p>
          <button
            type="button"
            className="btn btn-quiet shrink-0"
            onClick={() => setRound(instead.map(({ entry }) => entry))}
          >
            Try again
          </button>
        </div>
      )}

      <div className="mt-3 h-[min(440px,50vh)] overflow-y-auto overscroll-contain pe-2 [scrollbar-gutter:stable]">
        <ul aria-label="Found">
          {found.map(({ entry, place }) => {
            const on = !off.has(entry.id);
            return (
              <li
                key={entry.id}
                className="flex items-center gap-4 border-b border-line py-2.5"
              >
                <Cover
                  src={place.posterURL || entry.coverURL}
                  title={entry.name}
                  className={`aspect-[2/3] w-10 shrink-0 !rounded ${on ? '' : 'opacity-40'}`}
                />
                <div className={`min-w-0 flex-1 ${on ? '' : 'opacity-50'}`}>
                  <bdi className="block truncate font-medium">{entry.name}</bdi>
                  <p className="truncate text-sm text-muted">
                    {nameOfSource(place.path.split('/')[1])}
                    {place.title !== entry.name && (
                      <>
                        {' as '}
                        <bdi>{place.title}</bdi>
                      </>
                    )}
                  </p>
                </div>
                <span className="shrink-0 text-sm text-muted">
                  {nameOfGroup(entry.group)}
                </span>
                <Switch
                  label={`Add ${entry.name}`}
                  on={on}
                  onChange={(next) =>
                    setOff((now) => {
                      const other = new Set(now);
                      if (next) other.delete(entry.id);
                      else other.add(entry.id);
                      return other;
                    })
                  }
                />
              </li>
            );
          })}
        </ul>
        {failed.length > 0 && done && (
          <section className="mt-6">
            <h3 className="font-semibold">
              {failed.length} couldn’t be looked for
            </h3>
            <p className="mt-1 text-sm leading-6 text-muted">
              A source didn’t answer.
            </p>
            <button
              type="button"
              className="btn btn-quiet mt-3"
              onClick={() => setRound([...failed])}
            >
              Try again
            </button>
          </section>
        )}
        {missing.length > 0 && (
          <section className="mt-6">
            <h3 className="font-semibold">
              {missing.length} not on your sources
            </h3>
            <p className="mt-1 text-sm leading-6 text-muted">
              Or there under another name. You can still search for them
              yourself.
            </p>
            <ul className="mt-2 text-sm leading-7">
              {missing.map(({ id, name }) => (
                <li key={id} className="truncate">
                  <bdi>{name}</bdi>
                </li>
              ))}
            </ul>
          </section>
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
        {!done && (
          <button
            type="button"
            onClick={() => stop.current?.abort()}
            className="btn bg-ink/10 hover:bg-ink/20"
          >
            Stop looking
          </button>
        )}
        <button
          type="button"
          disabled={!done || !wanted.length}
          onClick={add}
          className="btn btn-primary min-w-40 disabled:opacity-40"
        >
          {wanted.length ? `Add ${countSeries(wanted.length)}` : 'Add'}
        </button>
      </div>
    </>
  );
}

function Form({ onDone }: { onDone: () => void }) {
  const user = account.use();
  const { data, error, retry } = useLoad(user && `bring in:${user.id}`, () =>
    getLists(),
  );
  const [choice, setChoice] = useState<Choice | null>(null);

  if (error) {
    return (
      <>
        <p className="leading-7 text-muted">
          AniList can’t be reached right now.
        </p>
        <button type="button" onClick={retry} className="btn btn-primary mt-4">
          Try again
        </button>
      </>
    );
  }
  if (!data) {
    return (
      <div aria-label="Loading your lists" className="space-y-3 pb-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton h-11" />
        ))}
      </div>
    );
  }
  return choice ? (
    <Results choice={choice} onBack={() => setChoice(null)} onDone={onDone} />
  ) : (
    <Choose all={data} onLook={setChoice} />
  );
}

const close = () => isOpen.set(false);

/** Mounted once, in `App`; `bringInLists` opens it */
export default function BringIn() {
  const open = isOpen.use();
  return (
    <Dialog open={open} onClose={close} title="Bring in your AniList" wide>
      {open && <Form onDone={close} />}
    </Dialog>
  );
}
