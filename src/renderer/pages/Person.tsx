import { useEffect, useRef, useState } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { Banner } from '../components/TitlePage';
import { AniListOf } from '../components/profile/AniListPart';
import Followers from '../components/profile/Followers';
import ProfileHeader, { factsOf } from '../components/profile/ProfileHeader';
import FollowButton from '../components/profile/FollowButton';
import InCommon from '../components/profile/InCommon';
import PersonMenu from '../components/profile/PersonMenu';
import ReportDialog from '../components/profile/ReportDialog';
import Status from '../components/profile/Status';
import TitleItem from '../components/profile/TitleItem';
import useLogIn from '../components/settings/useLogIn';
import Row from '../components/ui/Row';
import Segmented from '../components/ui/Segmented';
import { Message } from '../components/ui/States';
import useDetails from '../components/useDetails';
import {
  RECENT,
  circle,
  inCircle,
  isFriend,
  lookAround,
  useFans,
} from '../lib/circle';
import useDiscord from '../lib/discord';
import { personPresence, sinceText } from '../lib/me';
import { AniListStats, Entry, usePerson } from '../lib/people';
import { usePosters } from '../lib/posters';
import { timeText } from '../lib/stats';
import { cloudUser, publicPage } from '../lib/store';

function Titles({
  title,
  items,
  owner,
  ask,
}: {
  title: string;
  items: Entry[];
  owner: string;
  ask: ReturnType<typeof useDetails>['ask'];
}) {
  const posterOf = usePosters();
  const fansOf = useFans();
  if (!items.length) return null;
  return (
    <Row title={title}>
      {items.map((item) => (
        <TitleItem
          key={item.path}
          title={item.title}
          path={item.path}
          note={item.note}
          coverURL={posterOf(item.coverURL, item.path)}
          // Whose profile this is goes without saying.
          fans={fansOf(item.path, item.title).filter(
            ({ username }) => username !== owner,
          )}
          onAsk={(e) => ask(e, { title: item })}
        />
      ))}
    </Row>
  );
}

const scoreText = (score: number) =>
  score ? `${(score / 10).toFixed(1)} / 10` : '';

function OnAniList({ stats }: { stats: AniListStats }) {
  const { minutes, anime, manga } = stats;
  const facts = [
    { label: 'Anime', value: anime.titles },
    { label: 'Episodes', value: anime.parts },
    { label: 'Watched for', value: minutes && timeText(minutes) },
    { label: 'Anime average', value: scoreText(anime.score) },
    { label: 'Manga', value: manga.titles },
    { label: 'Chapters', value: manga.parts },
    { label: 'Manga average', value: scoreText(manga.score) },
  ].filter(({ value }) => value);
  if (!facts.length) return null;
  return (
    <section
      aria-label="On AniList"
      className="mb-12 rounded-xl bg-surface px-6 py-5"
    >
      <h2 className="font-heading text-lg font-semibold">On AniList</h2>
      <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-semibold tabular-nums">
              {value.toLocaleString('en')}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Loading() {
  return (
    <div aria-hidden className="-mt-16">
      <div className="h-60 bg-surface xl:h-[304px]" />
      <div className="mx-auto flex max-w-[1240px] gap-8 px-8">
        <div className="relative -mt-16 h-40 w-40 shrink-0 rounded-lg bg-line ring-4 ring-paper xl:-mt-20 xl:h-48 xl:w-48" />
        <div className="flex-1 pt-6">
          <div className="skeleton h-11 w-72" />
          <div className="skeleton mt-4 h-5 w-48" />
        </div>
      </div>
    </div>
  );
}

/** The profile of someone who made it public */
export default function Person() {
  const { username = '' } = useParams();
  const user = cloudUser.use();
  const mine = publicPage.use();
  const { start } = useLogIn();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [reporting, setReporting] = useState(false);
  const active = !!user && !user.expired;
  const { data, error, retry, look } = usePerson(username, active);
  // Following them changes how many do.
  const latest = useRef(look);
  latest.current = look;
  useEffect(() => circle.subscribe(() => latest.current()), []);
  const { ask, details } = useDetails();
  const people = circle.use()?.people;
  const shown = active && !error ? data?.person : null;
  useDiscord(
    shown && shown.username !== mine?.username ? personPresence(shown) : null,
  );
  useEffect(() => {
    lookAround(RECENT);
  }, [username]);

  if (!active || error || (data && !data.person)) {
    let title = 'This profile is private';
    let text =
      "It doesn't exist, or whoever it belongs to doesn't share it any more.";
    let action = (
      <Link to="/people" className="btn btn-primary">
        Find people
      </Link>
    );
    if (!active) {
      title = 'Log in to see profiles';
      text = 'They are only shown to people with an account.';
      action = (
        <button type="button" className="btn btn-primary" onClick={start}>
          Log in with Google
        </button>
      );
    } else if (error) {
      title = "This profile couldn't be loaded";
      text = 'Check your connection, or try again in a minute.';
      action = (
        <button type="button" className="btn btn-primary" onClick={retry}>
          Try again
        </button>
      );
    }
    return (
      <div className="mx-auto max-w-[1240px] px-8">
        <Message title={title} action={action}>
          {text}
        </Message>
      </div>
    );
  }
  if (!data?.person) return <Loading />;

  const { person } = data;
  const { name, picture, banner, favorites, watched, read, stats, anilistId } =
    person;
  const onAniList = !!anilistId && params.get('tab') === 'anilist';
  const since = sinceText(person.since);
  const isMe = mine?.username === person.username;
  const known = isMe ? undefined : inCircle(people, person.username);
  // The button says it of friends.
  const followsMe = known?.followed && !known.follows;
  const empty = !favorites.length && !watched.length && !read.length;

  return (
    <div className="-mt-16 pb-10">
      <Banner
        key={banner ?? picture}
        src={banner}
        poster={picture ?? favorites[0]?.coverURL ?? ''}
      />
      <div className="mx-auto max-w-[1240px] px-8">
        <ProfileHeader
          name={name}
          picture={picture}
          bio={person.bio}
          titles={person.titles}
          ownTitle={person.ownTitle}
          under={`@${person.username}${since && `, member since ${since}`}${followsMe ? ', follows you' : ''}`}
          people={
            <>
              <Status username={person.username} linked className="mt-2" />
              {person.followers !== undefined && (
                <Followers
                  key={person.username}
                  username={person.username}
                  followers={person.followers}
                  following={person.following ?? 0}
                />
              )}
            </>
          }
          facts={stats ? factsOf(stats) : []}
          actions={
            isMe ? (
              <Link to="/profile" className="btn btn-quiet">
                Your profile
              </Link>
            ) : (
              <>
                <PersonMenu
                  person={person}
                  onReport={() => setReporting(true)}
                />
                {known && isFriend(known) && (
                  <Link
                    to={`/chat/${person.username}`}
                    className="btn btn-quiet"
                  >
                    Message
                  </Link>
                )}
                <FollowButton person={person} />
              </>
            )
          }
        />
        {anilistId && (
          <div className="mb-8 mt-10">
            <Segmented<'reimi' | 'anilist'>
              label="Part of the profile"
              value={onAniList ? 'anilist' : 'reimi'}
              options={[
                { value: 'reimi', label: 'Overview' },
                { value: 'anilist', label: 'AniList' },
              ]}
              onChange={(to) =>
                navigate(to === 'anilist' ? '?tab=anilist' : '?', {
                  replace: true,
                  state: { keepScroll: true },
                })
              }
            />
          </div>
        )}
        {onAniList ? (
          <AniListOf key={anilistId} id={anilistId} />
        ) : (
          <div className={anilistId ? '' : 'mt-12'}>
            {!isMe && <InCommon person={person} ask={ask} />}
            {person.anilist && !anilistId && (
              <OnAniList stats={person.anilist} />
            )}
            {[
              { title: 'Last watched', items: watched },
              { title: 'Last read', items: read },
              { title: 'Favorites', items: favorites },
            ].map(({ title, items }) => (
              <Titles
                key={title}
                title={title}
                items={items}
                owner={person.username}
                ask={ask}
              />
            ))}
            {empty && (
              <p className="text-muted">
                <bdi>{name}</bdi> doesn&apos;t show any titles.
              </p>
            )}
          </div>
        )}
      </div>
      {details}
      <ReportDialog
        username={person.username}
        open={reporting}
        onClose={() => setReporting(false)}
      />
    </div>
  );
}
