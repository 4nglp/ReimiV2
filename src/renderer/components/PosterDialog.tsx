import { ChangeEvent, ReactNode, useEffect, useRef, useState } from 'react';
import Cover from './ui/Cover';
import Dialog from './ui/Dialog';
import { say, sayUndo } from './ui/Toast';
import { useLoad } from '../lib/load';
import { findPosters } from '../lib/posterSearch';
import { choosePoster, keepPicture, linkOf } from '../lib/posters';
import createSignal from '../lib/signal';
import { posters } from '../lib/store';
import { safeDecode } from '../lib/text';
import { isAnimeSource } from '../sources/anime';

type Subject = {
  title: string;
  /** The source's own poster */
  own: string;
  /** Its pages; an anime can have two */
  paths: string[];
};

const subject = createSignal<Subject | null>(null);

/** Opens the window, from anywhere */
export const changePoster = (of: Subject) => subject.set(of);

function Option({
  src,
  title,
  label,
  on,
  onPick,
}: {
  src: string;
  title: string;
  label: ReactNode;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={on}
        title={title}
        onClick={onPick}
        className="group block w-full text-start"
      >
        <span className="relative block">
          <Cover
            src={src}
            title={title}
            className="aspect-[2/3] w-full !rounded-lg"
          />
          <span
            aria-hidden
            className={`absolute inset-0 rounded-lg ring-ink transition-shadow duration-150 ${on ? 'ring-2' : 'group-hover:ring-1'}`}
          />
        </span>
        <bdi
          className={`mt-1.5 block truncate text-xs transition-colors duration-150 ${on ? 'font-medium' : 'text-muted'}`}
        >
          {label}
        </bdi>
      </button>
    </li>
  );
}

function Form({ of, onDone }: { of: Subject; onDone: () => void }) {
  const { title, own, paths } = of;
  const [saved] = useState(() =>
    paths.map((path) => posters.get()[safeDecode(path)]).find(Boolean),
  );
  const [picked, setPicked] = useState(saved);
  /** Pasted or from the computer, which no search finds */
  const [added, setAdded] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const anime = isAnimeSource(paths[0].split('/')[1]);
  const { data, error, retry } = useLoad(
    `posters:${anime ? 'anime' : 'manga'}:${typed || title}:${!!typed}`,
    () => findPosters(title, typed, anime),
  );

  const add = (url: string) => {
    setAdded((all) => [url, ...all.filter((other) => other !== url)]);
    setPicked(url);
    setProblem('');
  };

  // A link is tried as a picture, anything else is searched for.
  useEffect(() => {
    setProblem('');
    const link = linkOf(text);
    let active = true;
    const timer = setTimeout(
      () => {
        if (!link) {
          setTyped(text.trim());
          return;
        }
        const image = new Image();
        image.referrerPolicy = 'no-referrer';
        image.onload = () => active && add(link);
        image.onerror = () =>
          active && setProblem('There is no picture at this link.');
        image.src = link;
      },
      link ? 0 : 400,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [text]);

  const addFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    // So that the same one can be chosen again
    e.target.value = '';
    if (!chosen) return;
    try {
      add(await keepPicture(chosen));
    } catch (err) {
      console.error(err);
      setProblem("This file can't be used as a picture.");
    }
  };

  const save = () => {
    if (picked !== saved) {
      try {
        const undo = choosePoster(paths, picked);
        sayUndo(picked ? 'Poster changed' : 'Original poster is back', undo);
      } catch (err) {
        console.error(err);
        say("The poster couldn't be saved");
      }
    }
    onDone();
  };

  const found = data ?? [];
  // The one it has now stays in sight when a search doesn't bring it up.
  const mine = [...new Set([...added, ...(saved ? [saved] : [])])].filter(
    (url) => added.includes(url) || !found.some((poster) => poster.url === url),
  );
  const seen = new Set([...mine, ...own.split('#')]);
  const others = found.filter(({ url }) => !seen.has(url) && seen.add(url));

  return (
    <>
      <div className="flex gap-6">
        <div className="w-[200px] shrink-0">
          <Cover
            key={picked ?? ''}
            src={picked ?? own}
            title={title}
            eager
            className="aspect-[2/3] w-full !rounded-xl"
          />
          <bdi className="mt-3 line-clamp-2 font-semibold leading-6">
            {title}
          </bdi>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex gap-3">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Search for a title, or paste a link to a picture"
              placeholder="Search a title, or paste a link"
              spellCheck={false}
              className="field h-11 min-w-0 flex-1 px-4"
            />
            <input
              ref={file}
              type="file"
              accept="image/*"
              hidden
              onChange={addFile}
            />
            <button
              type="button"
              onClick={() => file.current?.click()}
              className="btn shrink-0 bg-ink/10 hover:bg-ink/20"
            >
              Choose a file
            </button>
          </div>
          <p role="status" className="min-h-6 pt-1.5 text-[13px] text-muted">
            {problem}
          </p>
          <ul className="-mx-2 grid h-[min(380px,42vh)] grid-cols-4 content-start gap-3 overflow-y-auto overscroll-contain px-2 py-1 [scrollbar-gutter:stable]">
            <Option
              src={own}
              title={title}
              label="Original"
              on={!picked}
              onPick={() => setPicked(undefined)}
            />
            {mine.map((url) => (
              <Option
                key={url}
                src={url}
                title={title}
                label={added.includes(url) ? 'Yours' : 'Now'}
                on={picked === url}
                onPick={() => setPicked(url)}
              />
            ))}
            {others.map((poster) => (
              <Option
                key={poster.url}
                src={poster.url}
                title={poster.title}
                label={poster.label}
                on={picked === poster.url}
                onPick={() => setPicked(poster.url)}
              />
            ))}
            {!data &&
              !error &&
              [1, 2, 3].map((i) => (
                <li key={i} aria-hidden className="skeleton aspect-[2/3]" />
              ))}
            {(error || (data && !others.length)) && (
              <li className="col-span-2 self-center px-2 text-sm text-muted">
                {error
                  ? "Other posters couldn't be loaded."
                  : 'No other posters were found. Try another of its names.'}
                {error && (
                  <button
                    type="button"
                    onClick={retry}
                    className="btn btn-quiet mt-3"
                  >
                    Try again
                  </button>
                )}
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-3">
        <button
          type="button"
          onClick={onDone}
          className="btn bg-ink/10 hover:bg-ink/20"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          className="btn btn-primary min-w-40"
        >
          Save
        </button>
      </div>
    </>
  );
}

const close = () => subject.set(null);

/** Mounted once, in `App`; `changePoster` opens it */
export default function PosterDialog() {
  const wanted = subject.use();
  // It stays while it fades out, and each one starts afresh.
  const [shown, setShown] = useState<Subject | null>(null);
  const count = useRef(0);
  useEffect(() => {
    if (!wanted) return;
    count.current += 1;
    setShown(wanted);
  }, [wanted]);

  if (!shown) return null;
  return (
    <Dialog
      key={count.current}
      open={wanted === shown}
      onClose={close}
      title="Change poster"
      wide
    >
      <Form of={shown} onDone={close} />
    </Dialog>
  );
}
