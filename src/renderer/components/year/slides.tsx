import { CSSProperties, ReactNode, useEffect, useState } from 'react';
import Cover from '../ui/Cover';
import { KindStats } from '../../lib/stats';
import { Kept, YEAR, inOtherWords } from '../../lib/year';

/* The pages of the year, each one thing said large */

const isStill = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const COUNTS_FOR = 1400;

/** Counts up to it, once */
function Counting({ to }: { to: number }) {
  const [at, setAt] = useState(() => (isStill() ? to : 0));
  useEffect(() => {
    if (isStill()) return undefined;
    const from = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const share = Math.min(1, (now - from) / COUNTS_FOR);
      setAt(Math.round(to * (1 - (1 - share) ** 4)));
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return (
    <span className="tabular-nums">
      <span className="sr-only">{to.toLocaleString('en')}</span>
      <span aria-hidden>{at.toLocaleString('en')}</span>
    </span>
  );
}

/** One after the other */
export const late = (ms: number): CSSProperties => ({
  animationDelay: `${ms}ms`,
});

function Large({ children }: { children: ReactNode }) {
  return (
    <p
      className="rise-in my-3 text-[clamp(72px,13vw,190px)] font-bold leading-none tracking-[-0.04em]"
      style={late(120)}
    >
      {children}
    </p>
  );
}

function Line({ children, after }: { children: ReactNode; after: number }) {
  return (
    <p
      className="rise-in max-w-[36ch] text-[clamp(22px,2.4vw,34px)] font-medium leading-tight"
      style={late(after)}
    >
      {children}
    </p>
  );
}

export function Opening({ name }: { name: string | undefined }) {
  return (
    <>
      <Line after={0}>{name ? <bdi>{name}</bdi> : 'Hello'}, this was your</Line>
      <p
        className="rise-in text-[clamp(120px,27vw,400px)] font-bold leading-[0.95] tracking-[-0.06em]"
        style={late(160)}
      >
        {YEAR}
      </p>
    </>
  );
}

export function Time({ minutes }: { minutes: number }) {
  const inHours = minutes >= 120;
  const amount = Math.round(inHours ? minutes / 60 : minutes);
  return (
    <>
      <Line after={0}>You watched for about</Line>
      <Large>
        <Counting to={amount} /> {inHours ? 'hours' : 'min'}
      </Large>
      <Line after={900}>{inOtherWords(minutes)}</Line>
    </>
  );
}

export function Parts({
  stats,
  verb,
  unit,
  noun,
}: {
  stats: KindStats<Kept>;
  verb: string;
  /** "episode" */
  unit: string;
  /** What the titles are, in the plural */
  noun: string;
}) {
  const { parts, titles, completed } = stats;
  return (
    <>
      <Line after={0}>You {verb}</Line>
      <Large>
        <Counting to={parts} />
      </Large>
      <Line after={900}>
        {unit}
        {parts === 1 ? '' : 's'} of {titles.toLocaleString('en')}{' '}
        {titles === 1 && noun === 'novels' ? 'novel' : noun}
        {completed > 0 && `, and finished ${completed} of them`}
      </Line>
    </>
  );
}

/** The one with the most, and those after it, each a little smaller */
export function Most({
  heading,
  items,
  unit,
}: {
  heading: string;
  items: Kept[];
  unit: string;
}) {
  const [first] = items;
  const amount = (done: number) =>
    `${done.toLocaleString('en')} ${unit}${done === 1 ? '' : 's'}`;
  return (
    <div className="flex w-full flex-col gap-[5vh]">
      <Line after={0}>{heading}</Line>
      <ol className="flex items-end gap-[2vw]">
        {items.map(({ key, title, coverURL, done }, i) => (
          <li
            key={key}
            className="rise-in min-w-0"
            style={{
              // Its height is what there is of the window.
              width: `min(${[23, 16, 14, 12, 10.5][i]}vw, ${[36, 25, 22, 19, 16.5][i]}vh)`,
              ...late(250 + i * 90),
            }}
          >
            <Cover
              src={coverURL}
              title={title}
              eager
              className="aspect-[2/3] w-full !rounded-lg"
            />
            <p className={`mt-3 font-semibold ${i ? 'text-sm' : 'text-lg'}`}>
              <bdi className="block truncate">{title}</bdi>
            </p>
            <p className="truncate text-sm tabular-nums text-ink/70">
              {amount(done)}
            </p>
          </li>
        ))}
      </ol>
      <span className="sr-only">{first.title} the most</span>
    </div>
  );
}

export function Genres({
  genres,
}: {
  genres: { name: string; share: number }[];
}) {
  return (
    <div className="w-full max-w-4xl">
      <Line after={0}>You kept going back to</Line>
      <ol className="mt-[5vh] space-y-[2.4vh]">
        {genres.map(({ name, share }, i) => (
          <li key={name} className="rise-in" style={late(200 + i * 90)}>
            <p
              className={`font-bold leading-tight tracking-[-0.02em] ${i ? 'text-[clamp(20px,2.6vw,36px)] text-ink/75' : 'text-[clamp(44px,7vw,100px)]'}`}
            >
              {name}
            </p>
            <span
              aria-hidden
              className="line-in mt-2 block h-1.5 rounded-full bg-ink"
              style={{ width: `${Math.max(4, share * 100)}%`, ...late(500) }}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}
