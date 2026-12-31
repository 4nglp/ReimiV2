import { FormEvent, useState } from 'react';
import { bringInLists } from '../BringIn';
import Section from './Section';
import Setting from './Setting';
import Cover from '../ui/Cover';
import Dialog from '../ui/Dialog';
import Switch from '../ui/Switch';
import { say } from '../ui/Toast';
import { AniListLogo } from '../ui/icons';
import { LOGIN_PAGE, logIn, logOut } from '../../lib/account';
import { AniListError } from '../../lib/anilist';
import {
  account,
  catchingUp,
  favorites,
  prefs,
  progress,
  sent,
  waiting,
  watching,
} from '../../lib/store';
import { ago, countSeries } from '../../lib/text';
import { finishedTitles, sendFinished, stopSending } from '../../lib/tracking';

const SHOWN = 5;

export function LoginForm({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true);
    setError('');
    try {
      say(`Logged in as ${await logIn(code)}`);
      onDone();
    } catch (reason) {
      console.error(reason);
      const refused =
        reason instanceof AniListError && [400, 401].includes(reason.status);
      setError(
        refused
          ? "AniList doesn't accept this code. Copy all of it and try again."
          : "AniList can't be reached. Try again in a minute.",
      );
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <p className="leading-7 text-muted">
        Approve Reimi on AniList&apos;s page. It then shows a code: copy it and
        paste it here.
      </p>
      <a
        href={LOGIN_PAGE}
        target="_blank"
        rel="noreferrer"
        className={`btn mt-4 ${code ? 'btn-quiet' : 'btn-primary'}`}
      >
        Open AniList
      </a>
      <label htmlFor="anilist-code" className="mt-6 block font-medium">
        Code
        <input
          id="anilist-code"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setError('');
          }}
          aria-invalid={!!error}
          aria-describedby="anilist-error"
          className="field mt-2 w-full"
        />
      </label>
      <p
        id="anilist-error"
        role="alert"
        className="mt-2 min-h-6 text-sm leading-6"
      >
        {error}
      </p>
      <button
        type="submit"
        disabled={busy || !code.trim()}
        className="btn btn-primary mt-3"
      >
        {busy ? 'Logging in' : 'Log in'}
      </button>
    </form>
  );
}

/** The last ones sent, by AniList's names, so a wrong match is noticed */
function LastSent() {
  const list = sent.use();
  if (!list.length) return null;
  return (
    <div className="px-5 py-4">
      <h3 className="font-medium">Last updates</h3>
      <ul className="mt-2">
        {list.slice(0, SHOWN).map(({ at, title, text }) => (
          <li
            key={`${at} ${title}`}
            className="flex items-baseline gap-4 py-1.5 text-sm leading-6"
          >
            <bdi className="min-w-0 flex-1 truncate">{title}</bdi>
            <span className="shrink-0 text-muted">{text}</span>
            <span className="w-16 shrink-0 text-end tabular-nums text-muted">
              {ago(at)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AniList() {
  const user = account.use();
  const { track, catchUp } = prefs.use();
  const queue = waiting.use();
  // So the number of finished titles stays right
  progress.use();
  watching.use();
  const [open, setOpen] = useState<'login' | 'send' | null>(null);
  const close = () => setOpen(null);

  const coming = catchingUp.use().length;
  const left = Object.values(queue).filter(({ old }) => old).length;
  const hearts = favorites.use().length;
  const finished = finishedTitles().length;
  const active = user && !user.expired;

  return (
    <Section id="anilist" title="AniList" logo={AniListLogo}>
      <Setting
        start={
          user?.avatar && (
            <Cover
              src={user.avatar}
              title=""
              eager
              className="h-11 w-11 !rounded-lg"
            />
          )
        }
        tour="anilist"
        title={user ? <bdi>{user.name}</bdi> : 'Account'}
        hint={
          (active && 'Your list on AniList follows what you finish here.') ||
          (user && 'AniList logged you out. Log in again to go on.') ||
          'Log in to keep your list there up to date with what you finish here.'
        }
      >
        <div className="flex gap-3">
          {!active && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setOpen('login')}
            >
              Log in
            </button>
          )}
          {user && (
            <button type="button" className="btn btn-quiet" onClick={logOut}>
              Log out
            </button>
          )}
        </div>
      </Setting>
      {active && (
        <>
          <Setting
            title="Update by itself"
            hint="When you finish or mark an episode or a chapter, or give a title a heart."
          >
            <Switch
              label="Update by itself"
              on={track}
              onChange={(on) => prefs.update((all) => ({ ...all, track: on }))}
            />
          </Setting>
          <Setting
            title="Continue from AniList"
            hint="Open a title and it is marked up to where you are there."
          >
            <Switch
              label="Continue from AniList"
              on={catchUp}
              onChange={(on) =>
                prefs.update((all) => ({ ...all, catchUp: on }))
              }
            />
          </Setting>
          <Setting
            tour="bring-in"
            title="Your lists"
            hint={
              coming
                ? `Marking where you are, ${countSeries(coming)} left.`
                : 'Add what is on them to your library. You see what was found first.'
            }
          >
            <button
              type="button"
              className="btn btn-quiet"
              onClick={bringInLists}
            >
              Bring them in
            </button>
          </Setting>
          <Setting
            title="Finished before"
            hint={
              left
                ? `Sending, ${countSeries(left)} left.`
                : 'Send what you finished and your favorites from before you logged in.'
            }
          >
            <button
              type="button"
              className="btn btn-quiet"
              disabled={!left && !finished && !hearts}
              onClick={() => (left ? stopSending() : setOpen('send'))}
            >
              {left ? 'Stop' : 'Send'}
            </button>
          </Setting>
          <LastSent />
        </>
      )}

      <Dialog
        open={open === 'login'}
        onClose={close}
        title="Log in with AniList"
      >
        {open === 'login' && <LoginForm onDone={close} />}
      </Dialog>
      <Dialog
        open={open === 'send'}
        onClose={close}
        title={
          finished ? `Send ${countSeries(finished)}` : 'Send your favorites'
        }
      >
        <p className="mb-6 leading-7 text-muted">
          What you read and watched is added to your list on AniList, and your
          favorites to those there. Nothing there goes down, and what is
          completed stays as it is. This can&apos;t be undone from Reimi.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              sendFinished();
              close();
            }}
          >
            Send
          </button>
          <button type="button" className="btn btn-quiet" onClick={close}>
            Cancel
          </button>
        </div>
      </Dialog>
    </Section>
  );
}
