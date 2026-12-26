import { useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router-dom';
import { Banner } from '../components/TitlePage';
import ContinueRow from '../components/continue/ContinueRow';
import AniListPart from '../components/profile/AniListPart';
import Avatar from '../components/profile/Avatar';
import EditProfile from '../components/profile/EditProfile';
import Totals from '../components/profile/Totals';
import useLogIn from '../components/settings/useLogIn';
import Cover from '../components/ui/Cover';
import Row from '../components/ui/Row';
import Segmented from '../components/ui/Segmented';
import { Message } from '../components/ui/States';
import { hasCloud, stopSignIn } from '../lib/cloud';
import {
  useCovers,
  useHistory,
  useReading,
  useWatching,
} from '../lib/continue';
import useDiscord from '../lib/discord';
import { profilePresence, useMe, useOwnBanner, useSince } from '../lib/me';
import { online } from '../lib/online';
import { Stats, statsOf, timeText } from '../lib/stats';
import { account, favorites, me } from '../lib/store';

const MAX_FAVORITES = 12;

function Header({ stats, onEdit }: { stats: Stats; onEdit: () => void }) {
  const { name = 'Your profile', bio, picture, since, user } = useMe();
  const { waiting, start } = useLogIn();
  const isOnline = online.use();
  const { anime, manga, novels, minutes } = stats;
  const facts = [
    { label: 'Episodes', value: anime.parts },
    { label: 'Watched for', value: minutes && timeText(minutes) },
    { label: 'Chapters', value: manga.parts + novels.parts },
    {
      label: 'Completed',
      value: anime.completed + manga.completed + novels.completed,
    },
  ].filter(({ value }) => value);
  const loggedOut = hasCloud && (!user || user.expired);
  let under = since && `Member since ${since}`;
  if (loggedOut) {
    under = user
      ? 'You were logged out. Log in again to keep your profile everywhere.'
      : 'Only on this computer. Log in to have it on every one.';
  }
  if (waiting) under = 'Go on in your browser.';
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
          </div>
          <div className="flex shrink-0 gap-3">
            {loggedOut && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!isOnline}
                onClick={waiting ? stopSignIn : start}
              >
                {waiting ? 'Cancel' : 'Log in with Google'}
              </button>
            )}
            <button type="button" className="btn btn-quiet" onClick={onEdit}>
              Edit profile
            </button>
          </div>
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

function Favorites() {
  const all = favorites.use();
  const coverOf = useCovers();
  if (!all.length) return null;
  return (
    <Row
      title="Favorites"
      action={
        all.length > MAX_FAVORITES && (
          <Link to="/favorites" className="btn btn-quiet">
            See all
          </Link>
        )
      }
    >
      {all
        .slice(-MAX_FAVORITES)
        .reverse()
        .map((item) => (
          <li key={item.path} className="group min-w-0">
            <Link
              to={item.path}
              draggable={false}
              className="block rounded-lg"
              title={item.title}
            >
              <Cover
                src={coverOf(item)}
                title={item.title}
                className="aspect-[2/3] w-full !rounded-lg [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]"
              />
              <bdi className="mt-3 line-clamp-2 text-[15px] font-medium leading-5">
                {item.title}
              </bdi>
            </Link>
          </li>
        ))}
    </Row>
  );
}

function Overview({ stats }: { stats: Stats }) {
  const seen = useWatching();
  const read = useReading();
  const hearts = favorites.use().length;
  if (!seen.length && !read.length && !hearts && !stats.minutes) {
    return (
      <Message
        title="Nothing here yet"
        action={
          <>
            <Link to="/anizone" className="btn btn-primary">
              Find an anime
            </Link>
            <Link to="/atsumaru" className="btn btn-quiet">
              Find a manga
            </Link>
          </>
        }
      >
        What you watch, read and give a heart shows here, with statistics of all
        of it.
      </Message>
    );
  }
  return (
    <>
      <ContinueRow title="Last watched" items={seen} />
      <ContinueRow title="Last read" items={read} />
      <Favorites />
      <Totals stats={stats} />
    </>
  );
}

type Tab = 'reimi' | 'anilist';

/** Whoever uses the app: their account, what they did, and their AniList */
export default function Profile() {
  const stats = statsOf(useHistory());
  const banner = useOwnBanner();
  const { picture = '' } = useMe();
  const [editing, setEditing] = useState(false);
  const { search } = useLocation();
  const navigate = useNavigate();
  useSince();
  useDiscord(profilePresence(me.use(), picture, account.use()?.name));
  const tab: Tab =
    new URLSearchParams(search).get('tab') === 'anilist' ? 'anilist' : 'reimi';

  return (
    <div className="-mt-16 pb-10">
      <Banner key={banner ?? picture} src={banner} poster={picture} />
      <div className="mx-auto max-w-[1240px] px-8">
        <Header stats={stats} onEdit={() => setEditing(true)} />
        <div className="mb-8 mt-10">
          <Segmented<Tab>
            label="Part of the profile"
            value={tab}
            options={[
              { value: 'reimi', label: 'Overview' },
              { value: 'anilist', label: 'AniList' },
            ]}
            onChange={(to) =>
              navigate(to === 'anilist' ? '?tab=anilist' : '/profile', {
                replace: true,
                state: { keepScroll: true },
              })
            }
          />
        </div>
        {tab === 'anilist' ? <AniListPart /> : <Overview stats={stats} />}
      </div>
      <EditProfile open={editing} onClose={() => setEditing(false)} />
    </div>
  );
}
