import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Banner } from '../components/TitlePage';
import ContinueRow from '../components/continue/ContinueRow';
import AniListPart from '../components/profile/AniListPart';
import EditProfile from '../components/profile/EditProfile';
import Followers from '../components/profile/Followers';
import ProfileHeader, { factsOf } from '../components/profile/ProfileHeader';
import PublicProfile from '../components/profile/PublicProfile';
import TitleItem from '../components/profile/TitleItem';
import Totals from '../components/profile/Totals';
import useLogIn from '../components/settings/useLogIn';
import Row from '../components/ui/Row';
import Segmented from '../components/ui/Segmented';
import { Message } from '../components/ui/States';
import useDetails from '../components/useDetails';
import { circle, useFans } from '../lib/circle';
import { faceURL, hasCloud, stopSignIn } from '../lib/cloud';
import {
  useCovers,
  useHistory,
  useReading,
  useWatching,
} from '../lib/continue';
import useDiscord from '../lib/discord';
import { profilePresence, useMe, useOwnBanner, useSince } from '../lib/me';
import { online } from '../lib/online';
import { naming } from '../lib/ownTitle';
import { titlesOf } from '../lib/people';
import { Stats, statsOf } from '../lib/stats';
import { account, favorites, me, publicPage } from '../lib/store';
import { useFirstOf } from '../sources/shown';

const MAX_FAVORITES = 12;

/** What others can find of it, for Discord */
function usePublic() {
  const mine = publicPage.use();
  const around = circle.use()?.people;
  if (!mine?.listed || mine.hidden) return undefined;
  return {
    username: mine.username,
    followers: around?.filter((one) => one.followed).length,
    pictureURL: faceURL(mine.face),
  };
}

function Header({ stats, onEdit }: { stats: Stats; onEdit: () => void }) {
  const { name = 'Your profile', bio, picture, since, user } = useMe();
  const { waiting, start } = useLogIn();
  const isOnline = online.use();
  const mine = publicPage.use();
  const around = circle.use()?.people;
  const [sharing, setSharing] = useState(false);
  const loggedOut = hasCloud && (!user || user.expired);
  let under = since && `Member since ${since}`;
  if (loggedOut) {
    under = user
      ? 'You were logged out. Log in again to keep your profile everywhere.'
      : 'Only on this computer. Log in to have it on every one.';
  }
  if (waiting) under = 'Go on in your browser.';
  if (mine?.listed && !loggedOut && !waiting) {
    under = `@${mine.username}${since && `, member since ${since}`}`;
  }
  return (
    <>
      <ProfileHeader
        name={name}
        picture={picture}
        under={under}
        people={
          mine?.listed &&
          !loggedOut &&
          around && (
            <Followers
              username={mine.username}
              followers={around.filter((one) => one.followed).length}
              following={around.filter((one) => one.follows).length}
            />
          )
        }
        titles={loggedOut ? [] : titlesOf(mine?.titles)}
        ownTitle={mine?.ownTitle}
        onOwnTitle={
          !loggedOut && isOnline && mine?.dayOne
            ? () => naming.set('edit')
            : undefined
        }
        bio={bio}
        facts={factsOf(stats)}
        actions={
          <>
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
            {hasCloud && !loggedOut && (
              <button
                type="button"
                className="btn btn-quiet"
                disabled={!isOnline}
                data-tour="make-public"
                onClick={() => setSharing(true)}
              >
                {mine?.listed ? 'Public profile' : 'Make public'}
              </button>
            )}
            <button
              type="button"
              data-tour="edit-profile"
              className="btn btn-quiet"
              onClick={onEdit}
            >
              Edit profile
            </button>
          </>
        }
      />
      <PublicProfile open={sharing} onClose={() => setSharing(false)} />
    </>
  );
}

function Favorites() {
  const all = favorites.use();
  const coverOf = useCovers();
  const fansOf = useFans();
  const { ask, details } = useDetails();
  if (!all.length) return null;
  return (
    <>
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
            <TitleItem
              key={item.path}
              title={item.title}
              path={item.path}
              coverURL={coverOf(item)}
              fans={fansOf(item.path, item.title)}
              onAsk={(e) =>
                ask(e, {
                  title: {
                    title: item.title,
                    path: item.path,
                    coverURL: item.posterURL,
                  },
                })
              }
            />
          ))}
      </Row>
      {details}
    </>
  );
}

function Overview({ stats }: { stats: Stats }) {
  const seen = useWatching();
  const read = useReading();
  const hearts = favorites.use().length;
  const firstAnime = useFirstOf('Anime');
  const firstManga = useFirstOf('Manga');
  if (!seen.length && !read.length && !hearts && !stats.minutes) {
    return (
      <Message
        title="Nothing here yet"
        action={
          <>
            {firstAnime && (
              <Link to={`/${firstAnime}`} className="btn btn-primary">
                Find an anime
              </Link>
            )}
            {firstManga && (
              <Link to={`/${firstManga}`} className="btn btn-quiet">
                Find a manga
              </Link>
            )}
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
  useDiscord(
    profilePresence(me.use(), picture, account.use()?.name, usePublic()),
  );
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
