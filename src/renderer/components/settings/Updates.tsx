import Setting from './Setting';
import { version } from '../../lib/changes';
import { online } from '../../lib/online';
import { ago } from '../../lib/text';
import { installUpdate, lookForUpdate, update } from '../../lib/updates';

/** The version, whether there is a newer one, and the way to it */
export default function Updates() {
  const { status, version: next, percent = 0, at } = update.use();
  const isOnline = online.use();

  const hint = {
    idle: 'Updates come by themselves.',
    never: 'Only the installed app can update itself.',
    checking: 'Looking for a newer version.',
    current: `This is the newest version. Checked ${at ? ago(at).toLowerCase() : 'just now'}.`,
    downloading: `Downloading Reimi ${next}, ${percent}%.`,
    ready: `Reimi ${next} is ready. The app closes and opens again.`,
    failed: isOnline
      ? "Couldn't look for updates. Try again in a minute."
      : "You're offline.",
  }[status];
  const busy = status === 'checking' || status === 'downloading';

  return (
    <div>
      <Setting title={`Reimi ${version}`} hint={hint}>
        {status === 'ready' ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={installUpdate}
          >
            Update now
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-quiet"
            disabled={busy || status === 'never' || !isOnline}
            onClick={lookForUpdate}
          >
            Check for updates
          </button>
        )}
      </Setting>
      {status === 'downloading' && (
        <div
          role="progressbar"
          aria-label="Download"
          aria-valuenow={percent}
          className="mx-5 mb-5 h-1 overflow-hidden rounded-full bg-line"
        >
          <span
            className="block h-full origin-left bg-ink transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${percent / 100})` }}
          />
        </div>
      )}
    </div>
  );
}
