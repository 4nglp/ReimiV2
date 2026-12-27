import { FormEvent, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from './Avatar';
import useLogIn from '../settings/useLogIn';
import Dialog from '../ui/Dialog';
import Switch from '../ui/Switch';
import { say } from '../ui/Toast';
import { stopSignIn } from '../../lib/cloud';
import {
  MAX_USERNAME,
  PARTS,
  Problem,
  checkPage,
  closePage,
  openPage,
  ownPictures,
  problemOf,
  shownToOthers,
  usernameFrom,
  usernameProblem,
} from '../../lib/people';
import {
  Part,
  PublicPage,
  account,
  cloudUser,
  me,
  publicPage,
} from '../../lib/store';

const PART_TEXT: Record<Part, { title: string; hint: string }> = {
  pictures: {
    title: 'Your own picture and banner',
    hint: 'From your computer, a link or AniList. Never the one from Google.',
  },
  favorites: { title: 'Favorites', hint: 'The last 12 you gave a heart.' },
  stats: {
    title: 'Statistics',
    hint: 'How much you watched and read, only in numbers.',
  },
  last: {
    title: 'Last watched and read',
    hint: 'Titles and how far you are in them.',
  },
  online: {
    title: 'When you are online',
    hint: 'Those who follow you also see what you are watching or reading.',
  },
  online_friends: {
    title: 'Only to friends',
    hint: 'Not to those who follow you without you following them.',
  },
  anilist: {
    title: 'AniList statistics',
    hint: 'Only numbers, not your name or your lists there.',
  },
  anilist_lists: {
    title: 'All of your AniList',
    hint: 'In a tab as on your own profile: your name, lists, favorites and activity there.',
  },
};

/** These only go with another one. */
const NEEDS: Partial<Record<Part, Part>> = {
  online_friends: 'online',
  anilist_lists: 'anilist',
};

const FAILED: Record<Problem, string> = {
  taken: 'Someone else has this username.',
  missing: "Public profiles aren't available yet.",
  other: "That didn't work. Try again in a minute.",
};

function Form({
  mine,
  onDone,
}: {
  mine: PublicPage | null;
  onDone: () => void;
}) {
  const profile = me.use();
  const id = useId();
  const [username, setUsername] = useState(
    () => mine?.username ?? usernameFrom(profile.name),
  );
  const [shows, setShows] = useState<Part[]>(
    () =>
      (mine?.listed && mine.shows) || [
        'pictures',
        'favorites',
        'stats',
        'online',
      ],
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const listed = !!mine?.listed;
  // It can be turned off where one isn't logged in there.
  const onAniList = !!account.use() || !!mine?.shows.includes('anilist');
  const parts = PARTS.filter(
    (part) =>
      (part !== 'anilist' || onAniList) &&
      (!NEEDS[part] || shows.includes(NEEDS[part]!)),
  );
  const wrong = usernameProblem(username);
  const shown = shownToOthers(profile, username || 'username');
  const own = ownPictures(profile);
  const picture =
    shown.picture ?? (shows.includes('pictures') ? own.picture : undefined);
  let leftOut = '';
  if (!picture && own.picture) {
    leftOut = 'Your picture is left out while the first switch is off. ';
  } else if (!picture && cloudUser.get()?.picture) {
    leftOut =
      'Your picture from Google is left out, choose one under Edit profile. ';
  }

  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true);
    setProblem('');
    try {
      await work();
      say(done);
      onDone();
    } catch (error) {
      console.error(error);
      setProblem(FAILED[problemOf(error)]);
      setBusy(false);
    }
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (wrong) setProblem(wrong);
    else {
      run(
        () =>
          openPage(
            username,
            shows.filter(
              (part) => part !== 'anilist_lists' || shows.includes('anilist'),
            ),
          ),
        listed ? 'Public profile saved' : 'Your profile is public',
      );
    }
  };

  return (
    <form onSubmit={save}>
      <div className="flex items-center gap-4 rounded-xl bg-ink/[0.05] p-4">
        <Avatar
          src={picture}
          name={shown.name}
          className="h-16 w-16 !rounded-lg !bg-line [&_bdi]:text-2xl"
        />
        <div className="min-w-0">
          <bdi className="block truncate text-lg font-semibold leading-6">
            {shown.name}
          </bdi>
          <span className="block truncate text-sm text-muted">
            @{username || 'username'}
          </span>
        </div>
      </div>
      <p className="mt-3 text-[13px] leading-5 text-muted">
        This is what people find. {leftOut}
        {!profile.name &&
          'Your name from Google is left out too, choose one under Edit profile. '}
        Your email is never shown.
      </p>
      {mine?.hidden && (
        <p role="status" className="mt-3 text-sm leading-6">
          Your profile was hidden after a report, so nobody can find it. Write
          to the address on Reimi&apos;s website if that is a mistake.
        </p>
      )}

      <label htmlFor={id} className="mb-2 mt-6 block text-sm font-medium">
        Username
      </label>
      <input
        id={id}
        type="text"
        value={username}
        maxLength={MAX_USERNAME}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={!!problem}
        aria-describedby={`${id}-hint`}
        onChange={(e) => {
          setUsername(e.target.value.toLowerCase().replace(/[\s-]/g, '_'));
          setProblem('');
        }}
        className="field w-full"
      />
      <p
        id={`${id}-hint`}
        role="status"
        className={`mt-2 min-h-5 text-[13px] leading-5 ${problem ? '' : 'text-muted'}`}
      >
        {problem || (username && wrong) || 'Nobody else can have the same one.'}
      </p>

      <h3 className="mt-5 text-sm font-medium">What else others see</h3>
      <ul className="mt-1">
        {parts.map((part) => {
          const { title, hint } = PART_TEXT[part];
          const on = shows.includes(part);
          return (
            <li
              key={part}
              className={`flex items-center gap-4 py-2.5 ${NEEDS[part] ? 'ps-6' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <p className="text-[15px] leading-6">{title}</p>
                <p className="text-[13px] leading-5 text-muted">{hint}</p>
              </div>
              <Switch
                label={title}
                on={on}
                onChange={(to) =>
                  setShows(
                    PARTS.filter((one) =>
                      one === part ? to : shows.includes(one),
                    ),
                  )
                }
              />
            </li>
          );
        })}
      </ul>

      <div className="mt-6 flex gap-3">
        {listed && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(closePage, 'Your profile is private again')}
            className="btn me-auto bg-ink/10 hover:bg-ink/20"
          >
            Make private
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary ms-auto min-w-32"
        >
          {listed ? 'Save' : 'Make public'}
        </button>
      </div>
      {listed && (
        <p className="mt-4 text-[13px] leading-5 text-muted">
          If you make it private, only your username is kept, so that nobody
          else can take it.{' '}
          <Link
            to={`/people/${mine.username}`}
            className="font-medium text-ink underline-offset-4 hover:underline"
          >
            See it as others do
          </Link>
        </p>
      )}
    </form>
  );
}

function Body({ onDone }: { onDone: () => void }) {
  const user = cloudUser.use();
  const mine = publicPage.use();
  const { waiting, start } = useLogIn();
  const [state, setState] = useState<'asking' | 'ready' | Problem>('asking');
  const id = user && !user.expired ? user.id : '';

  // Another computer may have changed it.
  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    setState('asking');
    checkPage()
      .then(() => active && setState('ready'))
      .catch((error) => {
        console.error(error);
        if (active) setState(problemOf(error));
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (!id) {
    return (
      <>
        <p className="mb-6 leading-7 text-muted">
          {waiting
            ? 'Go on in your browser.'
            : 'With a public profile others can find you by name. Yours is private until you turn it on, and that needs an account.'}
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={waiting ? stopSignIn : start}
        >
          {waiting ? 'Cancel' : 'Log in with Google'}
        </button>
      </>
    );
  }
  if (state === 'asking') {
    return (
      <div aria-busy className="space-y-4">
        <div className="skeleton h-24 rounded-xl" />
        <div className="skeleton h-12" />
        <div className="skeleton h-40" />
      </div>
    );
  }
  if (state !== 'ready') {
    return <p className="leading-7 text-muted">{FAILED[state]}</p>;
  }
  return <Form mine={mine} onDone={onDone} />;
}

/** Whether others can find one's profile, by which name, and what is on it */
export default function PublicProfile({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  // Each opening starts afresh, and it stays while it fades out.
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (open) setCount((n) => n + 1);
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title="Public profile">
      {count > 0 && <Body key={count} onDone={onClose} />}
    </Dialog>
  );
}
