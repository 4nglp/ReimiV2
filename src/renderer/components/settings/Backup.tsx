import { ChangeEvent, useRef, useState } from 'react';
import Section from './Section';
import Setting from './Setting';
import Dialog from '../ui/Dialog';
import { say, sayUndo } from '../ui/Toast';
import {
  bringBack,
  changesOf,
  countChanges,
  fileName,
  openBackup,
  writeBackup,
} from '../../lib/backup';

type File = NonNullable<Awaited<ReturnType<typeof openBackup>>>;

function save() {
  const url = URL.createObjectURL(
    new Blob([writeBackup()], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName();
  link.click();
  // Windows asks where to, and it is read only after that.
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
}

const dayOf = (at: number) =>
  new Date(at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

const words = (count: number, one: string, many = `${one}s`) =>
  count > 0 ? [`${count} ${count === 1 ? one : many}`] : [];

/** What the file would add, before it does */
function Preview({ file, onDone }: { file: File; onDone: () => void }) {
  const [changes] = useState(() => changesOf(file));
  const count = countChanges(changes);
  const lines = [
    ...words(count.titles, 'title for your library', 'titles for your library'),
    ...words(
      count.places,
      'title with more read or watched',
      'titles with more read or watched',
    ),
    ...words(count.favorites, 'favorite'),
    ...words(count.categories, 'category', 'categories'),
    ...words(count.other, 'setting or detail', 'settings and details'),
  ];
  const from = file.at ? ` from ${dayOf(file.at)}` : '';

  const add = () => {
    try {
      sayUndo('Your backup is back', bringBack(changes));
    } catch (error) {
      console.error(error);
      say('It couldn’t be brought back');
    }
    onDone();
  };

  if (!lines.length) {
    return (
      <>
        <p className="leading-7 text-muted">
          You have everything that is in this backup{from} already.
        </p>
        <div className="mt-6 flex justify-end">
          <button type="button" className="btn btn-primary" onClick={onDone}>
            Done
          </button>
        </div>
      </>
    );
  }
  return (
    <>
      <p className="leading-7 text-muted">This backup{from} adds:</p>
      <ul className="mt-3 divide-y divide-line rounded-xl bg-ink/5 px-5 py-1">
        {lines.map((line) => (
          <li key={line} className="py-3">
            {line}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm leading-6 text-muted">
        Nothing is taken away, and what you read or changed since stays as it
        is.
      </p>
      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          className="btn bg-ink/10 hover:bg-ink/20"
          onClick={onDone}
        >
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={add}>
          Bring it back
        </button>
      </div>
    </>
  );
}

/** Everything as a file, for whoever has no account or doesn't rely on it */
export default function Backup() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [open, setOpen] = useState(false);
  const [times, setTimes] = useState(0);

  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    // So that the same one can be chosen again
    e.target.value = '';
    if (!chosen) return;
    const found = await openBackup(chosen).catch(() => null);
    if (!found) {
      say('This file isn’t a backup of Reimi');
      return;
    }
    setFile(found);
    setTimes((n) => n + 1);
    setOpen(true);
  };

  return (
    <Section id="backup" title="Backup">
      <Setting
        tour="backup-save"
        title="Save everything to a file"
        hint="Your library, progress, categories, favorites and settings. Not your logins, nor what you downloaded."
      >
        <button type="button" className="btn btn-quiet" onClick={save}>
          Save a file
        </button>
      </Setting>
      <Setting
        tour="backup-open"
        title="Bring a backup back"
        hint="Adds what is missing here. An old file never undoes what you read since."
      >
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          aria-label="Backup file"
          hidden
          onChange={read}
        />
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => input.current?.click()}
        >
          Choose a file
        </button>
      </Setting>
      {file && (
        <Dialog
          key={times}
          open={open}
          onClose={() => setOpen(false)}
          title="Bring a backup back"
        >
          <Preview file={file} onDone={() => setOpen(false)} />
        </Dialog>
      )}
    </Section>
  );
}
