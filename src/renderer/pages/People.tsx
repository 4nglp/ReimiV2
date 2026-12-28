import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Blocked from '../components/profile/Blocked';
import FoundPerson from '../components/profile/FoundPerson';
import Suggested from '../components/profile/Suggested';
import Tips from '../components/profile/Tips';
import PublicProfile from '../components/profile/PublicProfile';
import useLogIn from '../components/settings/useLogIn';
import { Message } from '../components/ui/States';
import { stopSignIn } from '../lib/cloud';
import {
  Known,
  RECENT,
  circle,
  inCircle,
  isFriend,
  lookAround,
  relationOf,
} from '../lib/circle';
import { canFind, usePeople } from '../lib/people';
import { markSeen, useNewCount } from '../lib/news';
import { around } from '../lib/presence';
import { cloudUser, publicPage } from '../lib/store';

const LIST = 'grid gap-3 xl:grid-cols-2';

/** Those one follows, friends first, and who follows without being followed */
function Circle({ people, fresh }: { people: Known[]; fresh: Set<string> }) {
  const here = around.use();
  const first = (list: Known[]) => [
    ...list.filter(({ username }) => here.has(username)),
    ...list.filter(({ username }) => !here.has(username)),
  ];
  const isNew = ({ username }: Known) => fresh.has(username);
  const groups = [
    { title: 'Friends', list: first(people.filter(isFriend)) },
    {
      title: 'Following',
      list: first(people.filter((one) => one.follows && !one.followed)),
    },
    {
      title: 'Followers',
      list: people
        .filter((one) => !one.follows)
        .sort((a, b) => Number(isNew(b)) - Number(isNew(a))),
    },
  ].filter(({ list }) => list.length);
  return groups.map(({ title, list }) => (
    <section key={title} aria-label={title} className="mb-10">
      <h2 className="mb-3 font-heading text-2xl font-semibold">
        {title}
        <span className="ms-3 text-base font-normal tabular-nums text-muted">
          {list.length}
        </span>
      </h2>
      <ul className={`-mx-3 ${LIST}`}>
        {list.map((person) => (
          <FoundPerson
            key={person.username}
            person={person}
            note={isNew(person) ? 'new' : ''}
          />
        ))}
      </ul>
    </section>
  ));
}

/** Finds the profiles of others, once they made them public */
export default function People() {
  const { search } = useLocation();
  const query = new URLSearchParams(search).get('q')?.trim() ?? '';
  const [words, setWords] = useState(query);
  const [editing, setEditing] = useState(false);
  const user = cloudUser.use();
  const mine = publicPage.use();
  const { waiting, start } = useLogIn();
  const active = !!user && !user.expired;

  useEffect(() => {
    const timer = setTimeout(() => setWords(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, error, retry } = usePeople(words, active && canFind(words));

  const known = circle.use()?.people;
  useEffect(() => {
    lookAround(RECENT);
  }, []);
  // They are still called new while the page is open.
  const fresh = useRef(new Set<string>());
  known?.forEach((one) => one.fresh && fresh.current.add(one.username));
  const count = useNewCount();
  useEffect(() => {
    if (count) markSeen();
  }, [count]);

  const own = active && !mine?.listed && (
    <button
      type="button"
      className="btn btn-quiet"
      onClick={() => setEditing(true)}
    >
      Make your profile public
    </button>
  );

  let content;
  if (!active) {
    content = (
      <Message
        title="Log in to find people"
        action={
          <button
            type="button"
            data-tour="people-login"
            className="btn btn-primary"
            onClick={waiting ? stopSignIn : start}
          >
            {waiting ? 'Cancel' : 'Log in with Google'}
          </button>
        }
      >
        {waiting
          ? 'Go on in your browser.'
          : 'Profiles are only shown to people with an account. Yours stays private until you make it public.'}
      </Message>
    );
  } else if (!canFind(query) && known?.length) {
    content = (
      <>
        <Circle people={known} fresh={fresh.current} />
        {!mine?.listed && (
          <p className="text-muted">
            Your profile is private, so nobody sees that you follow them.
          </p>
        )}
      </>
    );
  } else if (!canFind(query)) {
    content = (
      <Message title="Search for someone" action={own}>
        Type a name or a username above. Only people who made their profile
        public can be found
        {mine?.listed ? `, and you are one of them: @${mine.username}.` : '.'}
      </Message>
    );
  } else if (error) {
    content = (
      <Message
        title="People couldn't be loaded"
        action={
          <button type="button" className="btn btn-primary" onClick={retry}>
            Try again
          </button>
        }
      >
        Check your connection, or try again in a minute.
      </Message>
    );
  } else if (data?.people === null) {
    content = (
      <Message title="Not available yet">
        Public profiles aren&apos;t turned on for Reimi yet.
      </Message>
    );
  } else if (!data || words !== query) {
    content = (
      <ul aria-hidden className={LIST}>
        {[1, 2, 3, 4].map((i) => (
          <li key={i} className="flex items-center gap-4 p-3">
            <div className="skeleton h-16 w-16 !rounded-lg" />
            <div className="flex-1">
              <div className="skeleton h-4 w-40" />
              <div className="skeleton mt-3 h-4 w-24" />
            </div>
          </li>
        ))}
      </ul>
    );
  } else if (!data.people.length) {
    content = (
      <Message title="Nobody found" action={own}>
        No public profile is called <bdi>“{query}”</bdi>. They may not have made
        theirs public.
      </Message>
    );
  } else {
    content = (
      <ul aria-label="People" className={`-mx-3 ${LIST}`}>
        {data.people.map((person) => (
          <FoundPerson
            key={person.username}
            person={person}
            note={
              person.username === mine?.username
                ? 'you'
                : relationOf(inCircle(known, person.username)).toLowerCase()
            }
          />
        ))}
      </ul>
    );
  }

  return (
    <div className="mx-auto max-w-[1240px] px-8 pb-16 pt-6">
      <h1 className="mb-6 text-4xl font-bold tracking-[-0.02em]">People</h1>
      {active && !canFind(query) && <Tips />}
      {content}
      {active && !canFind(query) && <Suggested />}
      {active && !canFind(query) && <Blocked />}
      <PublicProfile open={editing} onClose={() => setEditing(false)} />
    </div>
  );
}
