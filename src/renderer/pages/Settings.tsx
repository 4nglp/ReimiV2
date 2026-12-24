import { ReactNode, useState } from 'react';
import Dialog from '../components/ui/Dialog';
import Segmented from '../components/ui/Segmented';
import { prefs, progress } from '../lib/store';

function Setting({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-line py-5">
      <div>
        <h3 className="font-medium">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-muted">{hint}</p>
      </div>
      {children}
    </div>
  );
}

export default function Settings() {
  const settings = prefs.use();
  const history = Object.keys(progress.use()).length;
  const [clearing, setClearing] = useState(false);
  const change = (next: Partial<typeof settings>) =>
    prefs.update((current) => ({ ...current, ...next }));

  return (
    <div className="max-w-3xl px-8 pb-16 pt-6">
      <h1 className="font-heading text-3xl font-semibold">Settings</h1>
      <h2 className="mt-8 font-heading text-2xl font-semibold">Reader</h2>
      <Setting
        title="View"
        hint="One page at a time, or one long strip you scroll."
      >
        <Segmented
          label="View"
          value={settings.mode}
          onChange={(mode) => change({ mode })}
          options={[
            { value: 'paged', label: 'Pages' },
            { value: 'strip', label: 'Strip' },
          ]}
        />
      </Setting>
      <Setting
        title="Next page"
        hint="The arrow key and side of the screen that move you forward."
      >
        <Segmented
          label="Next page"
          value={settings.forward}
          onChange={(forward) => change({ forward })}
          options={[
            { value: 'right', label: 'Right' },
            { value: 'left', label: 'Left' },
          ]}
        />
      </Setting>
      <Setting
        title="Fullscreen"
        hint="Open chapters in fullscreen. Press F while reading to switch."
      >
        <Segmented
          label="Fullscreen"
          value={settings.fullscreen ? 'on' : 'off'}
          onChange={(value) => change({ fullscreen: value === 'on' })}
          options={[
            { value: 'on', label: 'On' },
            { value: 'off', label: 'Off' },
          ]}
        />
      </Setting>
      <Setting
        title="Reading history"
        hint="Chapters you finished and the page you stopped on."
      >
        <button
          type="button"
          className="btn btn-quiet"
          disabled={history === 0}
          onClick={() => setClearing(true)}
        >
          Clear history
        </button>
      </Setting>

      <h2 className="mt-10 font-heading text-2xl font-semibold">Discord</h2>
      <Setting
        title="Show on your profile"
        hint="Friends see what you watch, read and browse, while Discord is open."
      >
        <Segmented
          label="Show on your profile"
          value={settings.discord ? 'on' : 'off'}
          onChange={(value) => change({ discord: value === 'on' })}
          options={[
            { value: 'on', label: 'On' },
            { value: 'off', label: 'Off' },
          ]}
        />
      </Setting>

      <Dialog
        open={clearing}
        onClose={() => setClearing(false)}
        title="Clear reading history"
      >
        <p className="mb-6 leading-7 text-muted">
          You will lose your place and the read marks in every manga. This can't
          be undone. Your library is not affected.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              progress.set({});
              setClearing(false);
            }}
          >
            Clear history
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setClearing(false)}
          >
            Cancel
          </button>
        </div>
      </Dialog>
    </div>
  );
}
