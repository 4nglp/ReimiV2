import { MouseEvent, useState } from 'react';
import { PersonCard, TitleCard } from './Cards';
import Statistics from './Statistics';
import useTitleMenu from './useTitleMenu';
import { LoginForm } from '../settings/AniList';
import Cover from '../ui/Cover';
import Dialog from '../ui/Dialog';
import Row from '../ui/Row';
import { LoadError, Message } from '../ui/States';
import { online } from '../../lib/online';
import {
  Activity,
  Profile as Data,
  Title,
  useProfile,
  useProfileOf,
} from '../../lib/profile';
import { timeText } from '../../lib/stats';
import { ago } from '../../lib/text';

function Skeleton() {
  return (
    <div aria-hidden>
      <div className="skeleton mb-14 h-[88px] !rounded-xl" />
      <div className="skeleton mb-4 h-8 w-48" />
      <div className="covers covers-row !overflow-hidden">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="skeleton aspect-[2/3] !rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function Header({ data }: { data: Data }) {
  const { anime, manga } = data;
  const facts = [
    { label: 'Episodes', value: anime.parts.toLocaleString('en') },
    { label: 'Watched for', value: anime.minutes && timeText(anime.minutes) },
    { label: 'Chapters', value: manga.parts.toLocaleString('en') },
  ].filter(({ value }) => value && value !== '0');
  return (
    <header className="mb-12 flex flex-wrap items-center gap-x-10 gap-y-4 rounded-xl bg-surface p-5">
      <div className="me-auto flex min-w-0 items-center gap-4">
        <Cover
          src={data.avatarURL}
          title={data.name}
          eager
          className="h-12 w-12 !rounded-lg"
        />
        <div className="min-w-0">
          <bdi className="block truncate font-semibold">{data.name}</bdi>
          {data.since > 0 && (
            <p className="text-sm text-muted">On AniList since {data.since}</p>
          )}
        </div>
      </div>
      {facts.length > 0 && (
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          {facts.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <a
        href={data.url}
        target="_blank"
        rel="noreferrer"
        className="btn bg-ink/10 hover:bg-ink/20"
      >
        Open on AniList
      </a>
    </header>
  );
}

function RecentActivity({
  list,
  onOpen,
}: {
  list: Activity[];
  onOpen: (e: MouseEvent, title: Title) => void;
}) {
  if (!list.length) return null;
  return (
    <section aria-label="Recent activity" className="mb-14">
      <h2 className="mb-3 font-heading text-2xl font-semibold">
        Recent activity
      </h2>
      <ul className="-mx-3 grid gap-x-10 lg:grid-cols-2">
        {list.map(({ id, text, at, title }) => (
          <li key={id}>
            <button
              type="button"
              aria-haspopup="menu"
              onClick={(e) => onOpen(e, title)}
              onContextMenu={(e) => onOpen(e, title)}
              className="flex w-full items-center gap-4 rounded-lg px-3 py-2.5 text-start transition-colors duration-150 hover:bg-surface"
            >
              <Cover
                src={title.coverURL}
                title=""
                className="h-16 w-11 !rounded"
              />
              <span className="min-w-0 flex-1">
                <bdi className="block truncate font-medium">{title.name}</bdi>
                <span className="mt-0.5 block truncate text-sm text-muted">
                  {text}
                </span>
              </span>
              <span className="shrink-0 text-sm tabular-nums text-muted">
                {ago(at)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Everything({ data }: { data: Data }) {
  const { openMenu, menu } = useTitleMenu();
  const { watching, reading, favorites } = data;
  const titles = (name: string, list: Title[]) =>
    list.length > 0 && (
      <Row title={name}>
        {list.map((title) => (
          <TitleCard key={title.id} title={title} onOpen={openMenu} />
        ))}
      </Row>
    );
  const people = (name: string, list: Data['favorites']['staff']) =>
    list.length > 0 && (
      <Row title={name}>
        {list.map((person) => (
          <PersonCard key={person.id} person={person} />
        ))}
      </Row>
    );
  const going = (name: string, list: Data['watching']) =>
    list.length > 0 && (
      <Row title={name}>
        {list.map((item) => (
          <TitleCard
            key={item.id}
            title={item}
            going={item}
            onOpen={openMenu}
          />
        ))}
      </Row>
    );

  return (
    <>
      <Header data={data} />
      {going('Watching now', watching)}
      {going('Reading now', reading)}
      {titles('Favorite anime', favorites.anime)}
      {titles('Favorite manga', favorites.manga)}
      {people('Favorite characters', favorites.characters)}
      {people('Favorite staff', favorites.staff)}
      {favorites.studios.length > 0 && (
        <section aria-label="Favorite studios" className="mb-14">
          <h2 className="mb-4 font-heading text-2xl font-semibold">
            Favorite studios
          </h2>
          <ul className="flex flex-wrap gap-2.5">
            {favorites.studios.map(({ id, name, url }) => (
              <li key={id}>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-quiet"
                >
                  <bdi>{name}</bdi>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Statistics anime={data.anime} manga={data.manga} />
      <RecentActivity list={data.activity} onOpen={openMenu} />
      {menu}
    </>
  );
}

/** The same of someone else, who chose to show it */
export function AniListOf({ id }: { id: number }) {
  const { data, error, retry } = useProfileOf(id);
  if (data) return <Everything data={data} />;
  return error ? (
    <Message
      title="Their AniList couldn't be loaded"
      action={
        <button type="button" className="btn btn-primary" onClick={retry}>
          Try again
        </button>
      }
    >
      It may be private there, or AniList is busy. Try again in a minute.
    </Message>
  ) : (
    <Skeleton />
  );
}

/** The profile's part that comes from AniList, for those who use it */
export default function AniListPart() {
  const { data, error, retry, user, active } = useProfile();
  const isOnline = online.use();
  const [asking, setAsking] = useState(false);
  const close = () => setAsking(false);

  if (!active) {
    return (
      <>
        <Message
          title={user ? 'AniList logged you out' : 'Do you use AniList?'}
          action={
            <button
              type="button"
              className="btn btn-primary"
              disabled={!isOnline}
              onClick={() => setAsking(true)}
            >
              Log in with AniList
            </button>
          }
        >
          {user
            ? 'Log in again to see your lists and keep them up to date.'
            : 'Log in to see your lists, favorites and statistics from there, and to keep them up to date with what you finish.'}
        </Message>
        <Dialog open={asking} onClose={close} title="Log in with AniList">
          {asking && <LoginForm onDone={close} />}
        </Dialog>
      </>
    );
  }
  if (data) return <Everything data={data} />;
  if (!isOnline) {
    return (
      <Message title="You're offline">
        What is on AniList shows here as soon as there is a connection.
      </Message>
    );
  }
  return error ? <LoadError source="AniList" retry={retry} /> : <Skeleton />;
}
