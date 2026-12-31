import { FormEvent, useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Titles from './Titles';
import Dialog from '../ui/Dialog';
import { say } from '../ui/Toast';
import { pageKind, touring } from '../../lib/guide';
import {
  MAX_TITLE,
  isOffered,
  naming,
  refusalOf,
  setOffered,
  tidyTitle,
  titleProblem,
} from '../../lib/ownTitle';
import { online } from '../../lib/online';
import { nameTitle, titlesOf } from '../../lib/people';
import { cloudUser, invited, prefs, publicPage } from '../../lib/store';
import { welcome } from '../../lib/welcome';

function Form({ onDone }: { onDone: () => void }) {
  const id = useId();
  const page = publicPage.use();
  const own = page?.ownTitle ?? '';
  const [title, setTitle] = useState(own);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const isOffer = naming.get() === 'offer';
  const next = tidyTitle(title);
  const others = titlesOf(page?.titles).filter((one) => one !== own);

  const save = async (wanted: string, done: string) => {
    setBusy(true);
    setProblem('');
    try {
      await nameTitle(wanted);
      onDone();
      say(done);
    } catch (error) {
      setProblem(refusalOf(error));
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const wrong = titleProblem(next);
    if (wrong) setProblem(wrong);
    else if (next === own) onDone();
    else save(next, 'Your title is on your profile');
  };

  return (
    <form onSubmit={submit}>
      <p className="text-[15px] leading-6 text-ink/75">
        {isOffer
          ? 'Thank you for being here from day one. You can now make up a title that only you have. It is on your profile, beside the ones you were given.'
          : 'Only you have it. It is on your profile, beside the ones you were given.'}
      </p>
      <label htmlFor={id} className="mt-5 block text-sm font-medium">
        Title
      </label>
      <input
        id={id}
        dir="auto"
        value={title}
        maxLength={MAX_TITLE}
        autoComplete="off"
        spellCheck={false}
        placeholder="Professional Rewatcher"
        aria-describedby={`${id}-problem`}
        onChange={(e) => {
          setTitle(e.target.value);
          setProblem('');
        }}
        className="field mt-2 w-full"
      />
      <p
        id={`${id}-problem`}
        role="status"
        className="min-h-6 pt-1.5 text-sm leading-[18px] text-muted"
      >
        {problem}
      </p>
      <h3 className="mt-3 text-sm font-medium">On your profile</h3>
      <Titles titles={next ? [...others, next] : others} own={next} />
      <div className="mt-7 flex justify-end gap-2">
        {own ? (
          <button
            type="button"
            disabled={busy}
            className="btn bg-ink/10 hover:bg-ink/20"
            onClick={() => save('', 'Your title is gone')}
          >
            Remove
          </button>
        ) : (
          <button
            type="button"
            className="btn bg-ink/10 hover:bg-ink/20"
            onClick={onDone}
          >
            {isOffer ? 'Later' : 'Cancel'}
          </button>
        )}
        <button
          type="submit"
          disabled={busy || !next}
          className="btn btn-primary"
        >
          {own ? 'Save' : 'Create title'}
        </button>
      </div>
    </form>
  );
}

/** Soon after the app has opened, not in the middle of it */
const WAIT = 1200;

/** Mounted once: offers it when the app is opened, and is the window for it */
export default function OwnTitle() {
  const open = naming.use();
  const { pathname } = useLocation();
  const kind = pageKind(pathname);
  // Each has to be asked every time, whatever the others say.
  const isWelcome = !!welcome.use();
  const isTouring = !!touring.use();
  const isInvited = invited.use();
  const covered = isWelcome || isTouring || isInvited;
  const offered = isOffered(publicPage.use(), prefs.use());
  const user = cloudUser.use();
  const canSave = online.use() && !!user && !user.expired;
  const isFree =
    canSave && !covered && !['reader', 'player', 'none'].includes(kind);

  useEffect(() => {
    if (!offered || !isFree) return undefined;
    const timer = setInterval(() => {
      // A window that is open already goes first, and so does the opening.
      if (document.querySelector('#splash, dialog[open], [role=menu]')) return;
      naming.set('offer');
      clearInterval(timer);
    }, WAIT);
    return () => clearInterval(timer);
  }, [offered, isFree]);

  const close = () => {
    if (
      naming.get() === 'offer' &&
      !publicPage.get()?.ownTitle &&
      !prefs.get().titleOffered
    ) {
      say('You can do that on your profile at any time');
    }
    setOffered();
    naming.set(null);
  };
  return (
    <Dialog
      open={!!open}
      onClose={close}
      title={open === 'offer' ? 'Create your own title' : 'Your own title'}
    >
      {open && <Form onDone={close} />}
    </Dialog>
  );
}
