import {
  ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import drawYear from '../components/year/picture';
import {
  Genres,
  Most,
  Opening,
  Parts,
  Time,
  late,
} from '../components/year/slides';
import useYearItems from '../components/year/useYearItems';
import Cover from '../components/ui/Cover';
import { CloseIcon } from '../components/ui/icons';
import { Message } from '../components/ui/States';
import { useLoad } from '../lib/load';
import { me, publicPage } from '../lib/store';
import { YEAR, findGenres, yearOf } from '../lib/year';

type Slide = {
  id: string;
  shown: ReactElement;
  /** Behind it, blurred */
  coverURL?: string;
};

/** The picture of it all, once it is drawn */
function Ending({
  draw,
  onAgain,
  onClose,
}: {
  draw: () => Promise<Blob>;
  onAgain: () => void;
  onClose: () => void;
}) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let made = '';
    let active = true;
    draw()
      .then((blob) => {
        if (!active) return undefined;
        made = URL.createObjectURL(blob);
        return setUrl(made);
      })
      .catch((error) => {
        console.error(error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      URL.revokeObjectURL(made);
    };
  }, [draw]);
  return (
    <div className="flex w-full items-center justify-center gap-[6vw]">
      {url ? (
        <img
          src={url}
          alt={`Your ${YEAR}, all of it at once`}
          className="rise-in aspect-[4/5] h-[min(74vh,860px)] rounded-xl outline outline-1 -outline-offset-1 outline-white/15"
        />
      ) : (
        !failed && (
          <span
            role="status"
            aria-label="Drawing the picture"
            className="skeleton aspect-[4/5] h-[min(74vh,860px)] !rounded-xl"
          />
        )
      )}
      <div className="rise-in pointer-events-auto max-w-xs" style={late(150)}>
        <p className="text-4xl font-bold leading-tight tracking-[-0.02em]">
          That was {YEAR}.
        </p>
        <p className="mt-3 text-lg text-ink/75">
          {failed
            ? 'The picture of it couldn’t be drawn.'
            : 'Keep it, or show it to someone.'}
        </p>
        <div className="mt-8 flex flex-col gap-3">
          {url && (
            <a
              href={url}
              download={`Reimi ${YEAR}.png`}
              className="btn btn-primary"
            >
              Save picture
            </a>
          )}
          <button type="button" onClick={onAgain} className="btn btn-quiet">
            Watch again
          </button>
          <button type="button" onClick={onClose} className="btn btn-quiet">
            Back to the library
          </button>
        </div>
      </div>
    </div>
  );
}

/** What was watched and read in the year, one page after the other */
export default function YearPage() {
  const navigate = useNavigate();
  const all = useYearItems();
  // It stays what it was while it is looked at.
  const items = useRef(all).current;
  const year = useMemo(() => yearOf(items), [items]);
  const name = me.use().name ?? publicPage.get()?.username;
  const { data: genres, error } = useLoad(
    year.empty ? null : `genres of ${YEAR}`,
    () => findGenres(items),
  );
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);

  const { anime, manga, novels, minutes } = year;
  const slides: Slide[] = [
    { id: 'opening', shown: <Opening name={name} /> },
    ...(minutes >= 1
      ? [
          {
            id: 'time',
            shown: <Time minutes={minutes} />,
            coverURL: (anime.most[1] ?? anime.most[0])?.coverURL,
          },
        ]
      : []),
    ...[
      {
        id: 'anime',
        stats: anime,
        verb: 'watched',
        unit: 'episode',
        noun: 'anime',
      },
      {
        id: 'manga',
        stats: manga,
        verb: 'read',
        unit: 'chapter',
        noun: 'manga',
      },
      {
        id: 'novels',
        stats: novels,
        verb: 'read',
        unit: 'chapter',
        noun: 'novels',
      },
    ].flatMap(({ id, stats, verb, unit, noun }): Slide[] =>
      stats.parts
        ? [
            {
              id: `${id} parts`,
              coverURL: (stats.most[2] ?? stats.most[0]).coverURL,
              shown: (
                <Parts stats={stats} verb={verb} unit={unit} noun={noun} />
              ),
            },
            {
              id: `${id} most`,
              coverURL: stats.most[0].coverURL,
              shown: (
                <Most
                  heading={
                    stats.most.length > 1
                      ? `You couldn’t put these ${noun === 'novels' ? 'novels' : noun} down`
                      : 'And all of them were of'
                  }
                  items={stats.most}
                  unit={unit}
                />
              ),
            },
          ]
        : [],
    ),
    ...(genres?.length
      ? [
          {
            id: 'genres',
            shown: <Genres genres={genres} />,
            coverURL: (manga.most[0] ?? anime.most[0] ?? novels.most[0])
              ?.coverURL,
          },
        ]
      : []),
  ];
  // The last one comes after these.
  const end = slides.length;
  const place = Math.min(at, end);
  const slide = slides[place];

  const close = useCallback(() => navigate('/'), [navigate]);
  const go = useCallback(
    (step: 1 | -1) =>
      setAt((now) => Math.max(0, Math.min(end, Math.min(now, end) + step))),
    [end],
  );
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.code === 'Space' && place < end) {
        if (!e.repeat) setHeld((now) => !now);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [close, go, place, end]);

  const top = genres?.[0]?.name;
  const draw = useCallback(() => drawYear(year, top, name), [year, top, name]);

  if (year.empty) {
    return (
      <div className="mx-auto flex h-full max-w-3xl flex-col justify-center px-8">
        <Message
          title={`Nothing of ${YEAR} is here`}
          action={
            <button type="button" className="btn btn-primary" onClick={close}>
              Back to the library
            </button>
          }
        >
          What you watch and read in Reimi would be.
        </Message>
      </div>
    );
  }
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-paper">
      {slide?.coverURL && (
        <div key={slide.coverURL} aria-hidden className="year-behind">
          <Cover
            src={slide.coverURL}
            title=""
            eager
            className="!absolute inset-0 !rounded-none after:hidden"
          />
        </div>
      )}
      <div className="relative z-20 flex items-center gap-3 px-8 pt-6">
        <div aria-hidden className="flex flex-1 gap-1.5">
          {[...slides.map(({ id }) => id), 'end'].map((id, i) => (
            <span
              key={id}
              className="h-1 flex-1 overflow-hidden rounded-full bg-ink/25"
            >
              {i <= place && (
                <span
                  data-held={held || undefined}
                  // Waits for the genres, which would come after the last one
                  onAnimationEnd={() => i === place && go(1)}
                  className={`block h-full origin-left bg-ink ${i === place && i < end && (genres || error || i < end - 1) ? 'year-line' : ''}`}
                />
              )}
            </span>
          ))}
        </div>
        <button
          type="button"
          aria-label="Close"
          title="Close (Esc)"
          onClick={close}
          className="btn btn-quiet btn-icon !bg-transparent"
        >
          <CloseIcon aria-hidden className="h-5 w-5" />
        </button>
      </div>
      {/* Left goes back and the rest goes on, as one is used to */}
      <button
        type="button"
        aria-label="Back"
        disabled={place === 0}
        onClick={() => go(-1)}
        className="absolute inset-y-0 start-0 z-10 w-1/4 cursor-default"
      />
      {place < end && (
        <button
          type="button"
          aria-label="Next"
          onClick={() => go(1)}
          className="absolute inset-y-0 end-0 z-10 w-3/4 cursor-default"
        />
      )}
      <section
        key={slide?.id ?? 'end'}
        aria-live="polite"
        className="pointer-events-none relative z-10 mx-auto flex min-h-0 w-full max-w-[1300px] flex-1 flex-col items-start justify-center px-[6vw] pb-10"
      >
        {slide ? (
          slide.shown
        ) : (
          <Ending draw={draw} onAgain={() => setAt(0)} onClose={close} />
        )}
      </section>
    </div>
  );
}
