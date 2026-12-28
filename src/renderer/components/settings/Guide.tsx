import { useState } from 'react';
import { Link } from 'react-router-dom';
import Section from './Section';
import Setting from './Setting';
import {
  GROUPS,
  First,
  firstSteps,
  offered,
  howTos,
  story,
  welcomeTour,
} from '../guide/tours';
import { HowTo, findHowTos, startTour } from '../../lib/guide';
import {
  account,
  categories,
  cloudUser,
  library,
  prefs,
  progress,
  watching,
} from '../../lib/store';

const play = (id: string) => {
  const found = howTos.find((one) => one.id === id);
  if (found) startTour(id, found.steps);
};

/** What Reimi is for, from the first look on, as books on a shelf */
function Story() {
  const stops = story();
  const [open, setOpen] = useState(0);
  return (
    <div className="px-5 py-5">
      <h3 className="font-medium">How it all goes together</h3>
      <ol className="mt-4 flex h-72 gap-1.5">
        {stops.map((stop, i) =>
          i === open ? (
            <li
              key={stop.name}
              className="flex min-w-0 flex-1 flex-col rounded-xl bg-ink p-6 text-paper"
            >
              <h4 className="font-heading text-3xl font-semibold">
                {stop.name}
              </h4>
              <p className="text-sm text-paper/65">{stop.by}</p>
              <p className="mt-3 max-w-[44ch] leading-6">{stop.text}</p>
              <p className="mt-2 max-w-[44ch] leading-6 text-paper/65">
                {stop.then}
              </p>
              <div className="mt-auto flex gap-2">
                <button
                  type="button"
                  className="btn h-10 bg-paper text-ink hover:bg-paper/80"
                  onClick={() => play(stop.howTo)}
                >
                  Show me
                </button>
                <Link
                  to={stop.page()}
                  className="btn h-10 bg-paper/10 hover:bg-paper/20"
                >
                  Open the page
                </Link>
              </div>
            </li>
          ) : (
            <li key={stop.name} className="flex w-14 shrink-0">
              <button
                type="button"
                onClick={() => setOpen(i)}
                className="flex w-full items-end justify-center rounded-xl bg-surface pb-5 transition-colors duration-150 hover:bg-line"
              >
                <span className="rotate-180 whitespace-nowrap font-heading text-xl font-semibold [writing-mode:vertical-rl]">
                  {stop.name}
                </span>
              </button>
            </li>
          ),
        )}
      </ol>
    </div>
  );
}

/** Only for those who still have some of them left */
function FirstSteps({ steps }: { steps: First[] }) {
  const done = steps.filter((one) => one.done).length;
  return (
    <div className="px-5 py-5">
      <h3 className="flex items-baseline gap-3 font-medium">
        First steps
        <span className="text-sm font-normal tabular-nums text-muted">
          {done} of {steps.length} done
        </span>
      </h3>
      <ul className="mt-2">
        {steps.map(({ name, howTo, done: isDone }) => (
          <li key={name} className="flex min-h-12 items-center gap-4">
            <span className={`flex-1 ${isDone ? 'text-muted' : ''}`}>
              {name}
            </span>
            {isDone ? (
              <span className="pe-4 text-sm text-muted">Done</span>
            ) : (
              <button
                type="button"
                aria-label={`Show me: ${name}`}
                onClick={() => play(howTo)}
                className="btn btn-quiet h-9 px-4 text-sm"
              >
                Show me
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Task({ task: { id, title, steps } }: { task: HowTo }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-t border-line first:border-t-0">
      <div className="flex min-h-14 items-center gap-3 pe-2.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="min-h-14 flex-1 rounded-lg px-4 py-2 text-start text-[15px] leading-5 -outline-offset-2 hover:underline hover:decoration-ink/40 hover:underline-offset-4"
        >
          {title}
        </button>
        <button
          type="button"
          aria-label={`Show me: ${title}`}
          onClick={() => startTour(id, steps)}
          className="btn btn-quiet h-9 px-4 text-sm"
        >
          Show me
        </button>
      </div>
      {open && (
        <ol className="space-y-3 px-4 pb-4 text-sm leading-6">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-3">
              <span className="w-3 shrink-0 tabular-nums text-muted">
                {i + 1}
              </span>
              <span>
                <span className="font-medium">{step.title}.</span>{' '}
                <span className="text-muted">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

/** Everything the guide has, to come back to */
export default function Guide() {
  const [query, setQuery] = useState('');
  // What is offered, and what is done already, follows from these.
  const kept = library.use().length > 0;
  const read = Object.keys(progress.use()).length;
  const seen = Object.keys(watching.use()).length;
  const sorted = categories.use().length > 0;
  cloudUser.use();
  account.use();
  prefs.use();
  const first = firstSteps({ kept, started: read + seen > 0, sorted });
  const found = findHowTos(offered(), query);
  return (
    <Section id="guide" title="Guide">
      <Setting
        title="Look around"
        hint="One minute to see where everything is. Press ? on any page to be shown that one."
      >
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => startTour('welcome', welcomeTour)}
        >
          Show me
        </button>
      </Setting>
      {first.some(({ done }) => !done) && <FirstSteps steps={first} />}
      <Story />
      <div className="px-5 py-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-60 flex-1" data-tour="how-tos">
            <h3 className="font-medium">How do I</h3>
            <p className="mt-0.5 text-sm leading-6 text-muted">
              Read the steps, or have them shown on the real page. Nothing is
              saved or changed for you.
            </p>
          </div>
          <input
            type="text"
            aria-label="Find in the guide"
            placeholder="Subtitles, offline, friends"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape' || !query) return;
              // Otherwise Escape also leaves the page.
              e.preventDefault();
              setQuery('');
            }}
            className="field w-64"
          />
        </div>
        {found.length === 0 && (
          <p role="status" className="pt-6 text-muted">
            Nothing here matches “{query.trim()}”. Try another word for it.
          </p>
        )}
        <div className="mt-2 gap-x-5 xl:columns-2">
          {GROUPS.map((group) => {
            const tasks = found.filter((one) => one.group === group);
            return (
              tasks.length > 0 && (
                <section
                  key={group}
                  aria-label={group}
                  className="break-inside-avoid pt-4"
                >
                  <h4 className="mb-2 text-sm text-muted">{group}</h4>
                  <ul className="rounded-xl border border-line">
                    {tasks.map((task) => (
                      <Task key={task.id} task={task} />
                    ))}
                  </ul>
                </section>
              )
            );
          })}
        </div>
      </div>
    </Section>
  );
}
