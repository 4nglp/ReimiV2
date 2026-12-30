import { ReactNode } from 'react';
import { useNavigationType } from 'react-router-dom';
import Avatar from './Avatar';
import Titles from './Titles';
import { Stats, timeText } from '../../lib/stats';

type Numbers = { completed: number; parts: number };

/** What all of it adds up to, in a line */
export function factsOf({
  minutes,
  anime,
  manga,
  novels,
}: Pick<Stats, 'minutes'> & Record<'anime' | 'manga' | 'novels', Numbers>) {
  return [
    { label: 'Episodes', value: anime.parts },
    { label: 'Watched for', value: minutes && timeText(minutes) },
    { label: 'Chapters', value: manga.parts + novels.parts },
    {
      label: 'Completed',
      value: anime.completed + manga.completed + novels.completed,
    },
  ].filter(({ value }) => value);
}

/** Who someone is, under their banner */
export default function ProfileHeader({
  name,
  picture,
  under,
  people = null,
  titles = [],
  ownTitle,
  onOwnTitle,
  bio,
  facts,
  actions,
}: {
  name: string;
  picture?: string;
  under: ReactNode;
  /** How many follow them */
  people?: ReactNode;
  titles?: string[];
  /** Which of them they made themselves */
  ownTitle?: string | null;
  onOwnTitle?: () => void;
  bio: string;
  facts: ReturnType<typeof factsOf>;
  actions: ReactNode;
}) {
  // Going back should feel like the page never left.
  const enter = useNavigationType() === 'POP' ? '' : 'rise-in';
  return (
    <header className="flex gap-8">
      <div className={`relative -mt-16 shrink-0 xl:-mt-20 ${enter}`}>
        <Avatar
          src={picture}
          name={name}
          className="h-40 w-40 !rounded-lg !bg-surface ring-4 ring-paper xl:h-48 xl:w-48 [&_bdi]:text-6xl"
        />
      </div>
      <div
        className={`min-w-0 flex-1 pt-6 ${enter}`}
        style={{ animationDelay: '60ms' }}
      >
        <div className="flex items-start justify-between gap-8">
          <div className="min-w-0">
            <h1 className="truncate pb-1.5 text-4xl font-bold leading-[1.1] tracking-[-0.02em] xl:text-5xl">
              <bdi>{name}</bdi>
            </h1>
            {under && <p className="mt-0.5 text-lg text-muted">{under}</p>}
            {people}
            <Titles titles={titles} own={ownTitle} onOwn={onOwnTitle} />
          </div>
          <div className="flex shrink-0 gap-3">{actions}</div>
        </div>
        {bio && (
          <p
            dir="auto"
            className="mt-4 max-w-[72ch] whitespace-pre-line break-words text-[15px] leading-7 text-ink/85"
          >
            {bio}
          </p>
        )}
        {facts.length > 0 && (
          <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
            {facts.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="font-semibold tabular-nums">
                  {value.toLocaleString('en')}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </header>
  );
}
