import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Avatar from '../components/profile/Avatar';
import PublicProfile from '../components/profile/PublicProfile';
import useLogIn from '../components/settings/useLogIn';
import { Message } from '../components/ui/States';
import { stopSignIn } from '../lib/cloud';
import { useLoad } from '../lib/load';
import { Found, canFind, findPeople, problemOf } from '../lib/people';
import { cloudUser, publicPage } from '../lib/store';

const LIST = 'grid gap-3 xl:grid-cols-2';

function PersonCard({ person, isMe }: { person: Found; isMe: boolean }) {
  const { username, name, bio, picture } = person;
  return (
    <li className="min-w-0">
      <Link
        to={`/people/${username}`}
        className="flex h-full items-center gap-4 rounded-xl p-3 transition-colors duration-150 hover:bg-surface"
      >
        <Avatar
          src={picture}
          name={name}
          className="h-16 w-16 !rounded-lg [&_bdi]:text-2xl"
        />
        <span className="min-w-0 flex-1">
          <bdi className="block truncate font-semibold leading-6">{name}</bdi>
          <span className="block truncate text-sm leading-5 text-muted">
            @{username}
            {isMe && ', you'}
          </span>
          {bio && (
            <bdi className="mt-0.5 block truncate text-sm leading-5 text-ink/80">
              {bio}
            </bdi>
          )}
        </span>
      </Link>
    </li>
  );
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

  const asks = active && canFind(words);
  const { data, error, retry } = useLoad(
    asks ? `people:${words.toLowerCase()}` : null,
    () =>
      findPeople(words)
        .then((people) => ({ people }))
        .catch((problem) => {
          // The database may not know of public profiles yet.
          if (problemOf(problem) === 'missing') return { people: null };
          throw problem;
        }),
  );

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
          <PersonCard
            key={person.username}
            person={person}
            isMe={person.username === mine?.username}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className="mx-auto max-w-[1240px] px-8 pb-16 pt-6">
      <h1 className="mb-6 text-4xl font-bold tracking-[-0.02em]">People</h1>
      {content}
      <PublicProfile open={editing} onClose={() => setEditing(false)} />
    </div>
  );
}
