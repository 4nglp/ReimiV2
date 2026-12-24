import { MouseEvent, useState } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { Banner } from '../components/TitlePage';
import { PersonCard, TitleCard } from '../components/profile/Cards';
import Statistics from '../components/profile/Statistics';
import useTitleMenu from '../components/profile/useTitleMenu';
import { LoginForm } from '../components/settings/AniList';
import Cover from '../components/ui/Cover';
import Dialog from '../components/ui/Dialog';
import Row from '../components/ui/Row';
import { LoadError, Message } from '../components/ui/States';
import { Activity, Profile as Data, Title, useProfile } from '../lib/profile';
import { ago } from '../lib/text';

const DAY = 24 * 60;

function Skeleton() {
  return (
    <div aria-hidden className="-mt-16">
      <div className="h-60 bg-surface xl:h-[304px]" />
      <div className="mx-auto max-w-[1240px] px-8">
        <div className="flex gap-8">
          <div className="relative -mt-16 h-40 w-40 shrink-0 rounded-lg bg-line ring-4 ring-paper xl:-mt-20 xl:h-48 xl:w-48" />
          <div className="flex-1 pt-6">
            <div className="skeleton h-11 w-1/3" />
            <div className="skeleton mt-7 h-10 w-1/2" />
          </div>
        </div>
        <div className="skeleton mb-4 mt-14 h-8 w-48" />
        <div className="covers covers-row !overflow-hidden">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton aspect-[2/3] !rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

function Header({ data }: { data: Data }) {
  const { anime, manga } = data;
  const days = anime.minutes / DAY;
  const facts = [
    { label: 'Episodes', value: anime.parts },
    { label: 'Days watched', value: Number(days.toFixed(days < 10 ? 1 : 0)) },
    { label: 'Chapters', value: manga.parts },
  ].filter(({ value }) => value > 0);
  // Going back should feel like the page never left.
  const enter = useNavigationType() === 'POP' ? '' : 'rise-in';
  return (
    <header className="flex gap-8">
      <div className={`relative -mt-16 shrink-0 xl:-mt-20 ${enter}`}>
        <Cover
          src={data.avatarURL}
          title={data.name}
          eager
          className="h-40 w-40 !rounded-lg !bg-surface ring-4 ring-paper xl:h-48 xl:w-48"
        />
      </div>
      <div
        className={`min-w-0 flex-1 pt-6 ${enter}`}
        style={{ animationDelay: '60ms' }}
      >
        <div className="flex items-start justify-between gap-8">
          <div className="min-w-0">
            <h1 className="truncate pb-1.5 text-4xl font-bold leading-[1.1] tracking-[-0.02em] xl:text-5xl">
              <bdi>{data.name}</bdi>
            </h1>
            {data.since > 0 && (
              <p className="mt-0.5 text-lg text-muted">
                On AniList since {data.since}
              </p>
            )}
          </div>
          <a
            href={data.url}
            target="_blank"
            rel="noreferrer"
            className="btn btn-quiet"
          >
            Open on AniList
          </a>
        </div>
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
        {data.bio && (
          <p
            dir="auto"
            className="mt-5 line-clamp-4 max-w-[72ch] whitespace-pre-line text-[15px] leading-7 text-ink/85"
          >
            {data.bio}
          </p>
        )}
      </div>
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
    <div className="-mt-16 pb-10">
      <Banner src={data.bannerURL} poster={data.avatarURL} />
      <div className="mx-auto max-w-[1240px] px-8">
        <Header data={data} />
        <div className="mt-12">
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
        </div>
      </div>
      {menu}
    </div>
  );
}

/** The AniList account of whoever is logged in */
export default function Profile() {
  const { data, error, retry, user, active } = useProfile();
  const [asking, setAsking] = useState(false);
  const close = () => setAsking(false);

  if (!active) {
    return (
      <div className="px-8">
        <Message
          title={user ? 'AniList logged you out' : 'Your AniList profile'}
          action={
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setAsking(true)}
              >
                Log in
              </button>
              <Link to="/settings" className="btn btn-quiet">
                Settings
              </Link>
            </>
          }
        >
          {user
            ? 'Log in again to see your profile and keep your list up to date.'
            : 'Log in to see your lists, favorites and statistics here, and to keep them up to date with what you finish.'}
        </Message>
        <Dialog open={asking} onClose={close} title="Log in with AniList">
          {asking && <LoginForm onDone={close} />}
        </Dialog>
      </div>
    );
  }
  if (error) {
    return (
      <div className="px-8">
        <LoadError source="AniList" retry={retry} />
      </div>
    );
  }
  return data ? <Everything data={data} /> : <Skeleton />;
}
