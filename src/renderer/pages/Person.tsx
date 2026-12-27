import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Banner } from '../components/TitlePage';
import ProfileHeader, { factsOf } from '../components/profile/ProfileHeader';
import ReportDialog from '../components/profile/ReportDialog';
import useLogIn from '../components/settings/useLogIn';
import Cover from '../components/ui/Cover';
import Row from '../components/ui/Row';
import { Message } from '../components/ui/States';
import { useLoad } from '../lib/load';
import { sinceText } from '../lib/me';
import { Entry, getPerson } from '../lib/people';
import { usePosters } from '../lib/posters';
import { cloudUser, publicPage } from '../lib/store';

function Titles({ title, items }: { title: string; items: Entry[] }) {
  const posterOf = usePosters();
  if (!items.length) return null;
  return (
    <Row title={title}>
      {items.map((item) => (
        <li key={item.path} className="group min-w-0">
          <Link
            to={item.path}
            draggable={false}
            className="block rounded-lg"
            title={item.title}
          >
            <Cover
              src={posterOf(item.coverURL, item.path)}
              title={item.title}
              className="aspect-[2/3] w-full !rounded-lg [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]"
            />
            {item.note && (
              <bdi className="mt-3 block truncate text-sm leading-5 text-muted">
                {item.note}
              </bdi>
            )}
            <bdi
              className={`line-clamp-2 text-[15px] font-medium leading-5 ${item.note ? 'mt-1' : 'mt-3'}`}
            >
              {item.title}
            </bdi>
          </Link>
        </li>
      ))}
    </Row>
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
  const [reporting, setReporting] = useState(false);
  const active = !!user && !user.expired;
  const { data, error, retry } = useLoad(
    active ? `person:${username.toLowerCase()}` : null,
    () => getPerson(username),
  );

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
  const { name, picture, banner, favorites, watched, read, stats } = person;
  const since = sinceText(person.since);
  const isMe = mine?.username === person.username;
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
          under={`@${person.username}${since && `, member since ${since}`}`}
          facts={stats ? factsOf(stats) : []}
          actions={
            isMe ? (
              <Link to="/profile" className="btn btn-quiet">
                Your profile
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => setReporting(true)}
              >
                Report
              </button>
            )
          }
        />
        <div className="mt-12">
          <Titles title="Last watched" items={watched} />
          <Titles title="Last read" items={read} />
          <Titles title="Favorites" items={favorites} />
          {empty && (
            <p className="text-muted">
              <bdi>{name}</bdi> doesn&apos;t show any titles.
            </p>
          )}
        </div>
      </div>
      <ReportDialog
        username={person.username}
        open={reporting}
        onClose={() => setReporting(false)}
      />
    </div>
  );
}
