import { ReactNode, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Choice, Choose, Connect, guide } from './steps';
import useLogIn from '../settings/useLogIn';
import { hasCloud, stopSignIn } from '../../lib/cloud';
import { online } from '../../lib/online';
import { cloudUser } from '../../lib/store';
import { choose, endWelcome, sourcesOf, welcome } from '../../lib/welcome';
import { sourceGroups, useSourceGroups } from '../../sources/shown';

type Step = {
  id: string;
  title: string;
  text: ReactNode[];
  body: ReactNode;
  /** With its picture beside the text */
  beside?: boolean;
};

const pages: Step[] = guide.map(({ demo, ...page }) => ({
  ...page,
  body: demo,
  beside: true,
}));

/** Over the whole app, which waits behind it (`inert` in `App`) */
function Pages({ isFirst }: { isFirst: boolean }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [at, setAt] = useState(0);
  const [choice, setChoice] = useState<Choice>({
    kinds: sourceGroups.map(({ kind }) => kind),
    language: 'both',
  });
  const user = cloudUser.use();
  const isOnline = online.use();
  const { waiting, start } = useLogIn();
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useSourceGroups()[0]?.sources[0];

  const steps: Step[] = isFirst
    ? [
        {
          id: 'choose',
          title: 'Welcome to Reimi',
          text: [
            'Two questions, and you can start. Settings has all of this for later.',
          ],
          body: <Choose choice={choice} onChange={setChoice} />,
        },
        {
          id: 'connect',
          title: 'Bring your accounts',
          text: ['All of them can wait. They are in Settings too.'],
          body: <Connect />,
        },
        ...pages,
      ]
    : pages;
  const step = steps[at];
  const isLast = at === steps.length - 1;
  const isChoosing = step.id === 'choose';
  const canGoOn = !isChoosing || choice.kinds.length > 0;

  const go = (to: number) => {
    // Someone who logged in has their own settings by now.
    if (isChoosing && to > at && !user) choose(choice.kinds, choice.language);
    setAt(to);
  };

  const leave = () => {
    if (isChoosing && !user && choice.kinds.length) {
      choose(choice.kinds, choice.language);
    }
    // A link may have opened a title behind it, which is where they go then.
    if (isFirst && pathname === '/') {
      const [kind] = sourceGroups.filter((group) =>
        choice.kinds.includes(group.kind),
      );
      const source = isChoosing
        ? kind && sourcesOf(kind.kind, choice.language).sources[0]
        : first;
      if (source && !user) navigate(`/${source.id}`);
    }
    endWelcome();
  };

  // The account has the answers already.
  const wasOut = useRef(!user);
  useEffect(() => {
    if (user && wasOut.current && isChoosing) setAt(1);
    wasOut.current = !user;
  }, [user, isChoosing]);

  useEffect(() => heading.current?.focus(), [at]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        // Otherwise the page behind it would go back.
        e.preventDefault();
        if (!isFirst) endWelcome();
      }
      if (!step.beside) return;
      if (e.key === 'ArrowRight' && !isLast) setAt(at + 1);
      if (e.key === 'ArrowLeft' && at > 0) setAt(at - 1);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [at, isFirst, isLast, step.beside]);

  let next = 'Next';
  if (isLast)
    next = isFirst && first && !user ? `Start with ${first.name}` : 'Done';

  return (
    <div
      role="dialog"
      aria-modal
      aria-labelledby="welcome-title"
      className="fade-in fixed inset-0 z-40 flex flex-col bg-paper"
    >
      <div className="flex h-16 shrink-0 items-center justify-between px-8">
        <span className="font-heading text-2xl font-semibold">Reimi</span>
        {!isLast && (
          <button
            type="button"
            className="rounded px-2 py-2 text-[15px] text-muted transition-colors duration-150 hover:text-ink"
            onClick={leave}
          >
            {isFirst ? 'Skip' : 'Close'}
          </button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 overflow-y-auto px-8 py-6">
        <div
          key={step.id}
          className={`turn m-auto grid w-full gap-x-16 gap-y-8 ${step.beside ? 'max-w-5xl items-center md:grid-cols-2' : 'max-w-3xl'}`}
        >
          <div>
            <h2
              ref={heading}
              id="welcome-title"
              tabIndex={-1}
              className="font-heading text-4xl font-semibold leading-tight outline-none"
            >
              {step.title}
            </h2>
            {step.text.map((text, i) => (
              <p
                // They never change.
                // eslint-disable-next-line react/no-array-index-key
                key={i}
                className="mt-4 max-w-[52ch] leading-7 text-muted"
              >
                {text}
              </p>
            ))}
          </div>
          <div className="min-w-0">{step.body}</div>
        </div>
      </div>

      <div className="flex min-h-20 shrink-0 items-center gap-4 px-8 pb-4">
        <span role="status" className="sr-only">
          Step {at + 1} of {steps.length}
        </span>
        <span aria-hidden className="me-auto flex gap-1.5">
          {steps.map(({ id }, i) => (
            <span
              key={id}
              className={`h-1 w-7 rounded-full transition-colors duration-200 ${i <= at ? 'bg-ink' : 'bg-line'}`}
            />
          ))}
        </span>
        {isChoosing && hasCloud && !user && (
          <button
            type="button"
            className="btn btn-quiet"
            disabled={!isOnline && !waiting}
            onClick={waiting ? stopSignIn : start}
          >
            {waiting ? 'Cancel, or go on in your browser' : 'I have an account'}
          </button>
        )}
        {at > 0 && (
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => go(at - 1)}
          >
            Back
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary min-w-28"
          disabled={!canGoOn}
          onClick={() => (isLast ? leave() : go(at + 1))}
        >
          {next}
        </button>
      </div>
    </div>
  );
}

/** Mounted once: the first launch, and the guide whenever it is asked for */
export default function Welcome() {
  const shown = welcome.use();
  return shown && <Pages key={shown} isFirst={shown === 'welcome'} />;
}
