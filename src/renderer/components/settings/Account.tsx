import { useState } from 'react';
import Section from './Section';
import Setting from './Setting';
import Cover from '../ui/Cover';
import Dialog from '../ui/Dialog';
import { say } from '../ui/Toast';
import { deleteAccount, hasCloud, stopSignIn } from '../../lib/cloud';
import { online } from '../../lib/online';
import { cloudUser } from '../../lib/store';
import { OtherAccount, logIn, logOut, syncNow, syncing } from '../../lib/sync';
import { ago } from '../../lib/text';

/** The account that keeps the library the same on every computer */
export default function Account() {
  const user = cloudUser.use();
  const { busy, failed, at } = syncing.use();
  const isOnline = online.use();
  const [waiting, setWaiting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState<'asked' | 'busy' | null>(null);
  if (!hasCloud) return null;
  const active = user && !user.expired;

  const start = async () => {
    setWaiting(true);
    try {
      const name = await logIn();
      if (name) say(`Logged in as ${name}`);
    } catch (error) {
      console.error(error);
      say(
        error instanceof OtherAccount
          ? 'Changes here belong to the last account. Log in to that one first.'
          : "Couldn't log in. Try again in a minute.",
      );
    }
    setWaiting(false);
  };

  const stop = async () => {
    setLeaving(true);
    await logOut();
    setLeaving(false);
  };

  const remove = async () => {
    setDeleting('busy');
    try {
      await deleteAccount();
      say('Your account was deleted');
      setDeleting(null);
    } catch (error) {
      console.error(error);
      say("Couldn't delete it. Try again in a minute.");
      setDeleting('asked');
    }
  };

  let state = at ? `Saved ${ago(at).toLowerCase()}.` : 'Not saved yet.';
  if (failed) state = "Couldn't save. It is tried again by itself.";
  if (busy) state = 'Saving.';
  if (!isOnline) state = "You're offline. It is saved once you're back.";

  let hint =
    'Log in to have your library, progress and settings on every computer.';
  if (user) hint = user.email;
  if (user?.expired) hint = 'You were logged out. Log in again to go on.';
  if (waiting) hint = 'Go on in your browser.';

  return (
    <Section title="Account">
      <Setting
        start={
          user?.picture && (
            <Cover
              src={user.picture}
              title=""
              eager
              className="h-11 w-11 !rounded-lg"
            />
          )
        }
        title={user ? <bdi>{user.name}</bdi> : 'Reimi account'}
        hint={hint}
      >
        <div className="flex gap-3">
          {waiting && (
            <button
              type="button"
              className="btn btn-quiet"
              onClick={stopSignIn}
            >
              Cancel
            </button>
          )}
          {!active && !waiting && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!isOnline}
              onClick={start}
            >
              Log in with Google
            </button>
          )}
          {user && !waiting && (
            <button
              type="button"
              className="btn btn-quiet"
              disabled={leaving}
              onClick={stop}
            >
              Log out
            </button>
          )}
        </div>
      </Setting>
      {active && (
        <>
          <Setting title="Your library" hint={state}>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={busy || !isOnline}
              onClick={syncNow}
            >
              Save now
            </button>
          </Setting>
          <Setting
            title="Delete account"
            hint="Removes it and all it has saved. This computer keeps its library."
          >
            <button
              type="button"
              className="btn btn-quiet"
              disabled={!isOnline}
              onClick={() => setDeleting('asked')}
            >
              Delete
            </button>
          </Setting>
        </>
      )}

      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete your account"
      >
        <p className="mb-6 leading-7 text-muted">
          Your account and everything saved in it are removed for good, and your
          computers stop following each other. What is on them stays.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn btn-danger"
            disabled={deleting === 'busy'}
            onClick={remove}
          >
            {deleting === 'busy' ? 'Deleting' : 'Delete account'}
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setDeleting(null)}
          >
            Cancel
          </button>
        </div>
      </Dialog>
    </Section>
  );
}
