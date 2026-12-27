import { useEffect, useState } from 'react';
import Dialog from '../ui/Dialog';
import {
  ChosenKeys,
  KeySet,
  canChoose,
  choose,
  isChanged,
  keyName,
  keyOfAction,
  keySets,
  takenBy,
  withoutChanges,
} from '../../lib/keys';
import { prefs } from '../../lib/store';

const KEY =
  'flex h-9 min-w-9 items-center justify-center rounded-md border border-b-2 px-2.5 text-sm font-medium transition-colors duration-150';

const setKeys = (keys: ChosenKeys) => prefs.update((all) => ({ ...all, keys }));

function Keys({ set }: { set: KeySet }) {
  const { keys } = prefs.use();
  /** The action that waits for its new key */
  const [waiting, setWaiting] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  /** What was there before going back to the defaults */
  const [before, setBefore] = useState<ChosenKeys | null>(null);

  useEffect(() => {
    if (!waiting) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      // Nothing else on the page may take it, nor the dialog Escape.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Escape') {
        setWaiting(null);
        return;
      }
      if (/^(Control|Alt|Shift|Meta)/.test(e.code)) return;
      if (!canChoose(set, e.code)) {
        setSaid(`${keyName(e.code)} can't be changed. Press another key.`);
        return;
      }
      const other = takenBy(set, waiting, e.code, keys);
      setSaid(
        other
          ? `${other.what} had ${keyName(e.code)}, and has ${keyName(keyOfAction(set, waiting, keys))} now.`
          : '',
      );
      setKeys(choose(set, waiting, e.code, keys));
      setBefore(null);
      setWaiting(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [waiting, keys, set]);

  return (
    <>
      <p className="text-[15px] text-muted">
        Click a key, then press the one you want. Escape always leaves.
      </p>
      <ul className="mt-4 divide-y divide-line">
        {keySets[set].map((action) => {
          const { id, what } = action;
          const waits = waiting === id;
          const name = keyName(keyOfAction(set, id, keys));
          return (
            <li key={id} className="flex h-14 items-center gap-2 text-[15px]">
              <span className="me-auto">{what}</span>
              {'also' in action && action.also && (
                <span className="px-2 text-sm text-muted">
                  {keyName(action.also)} too
                </span>
              )}
              <button
                type="button"
                aria-label={
                  waits ? `Press a key for ${what}` : `${what}: ${name}`
                }
                onClick={() => {
                  setSaid('');
                  setWaiting(waits ? null : id);
                }}
                onBlur={() => setWaiting((now) => (now === id ? null : now))}
                className={`${KEY} ${waits ? 'border-ink bg-ink text-paper' : 'border-ink/20 bg-line hover:border-ink/60'}`}
              >
                {waits ? 'Press a key' : name}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sticky -bottom-6 -mx-6 -mb-6 flex min-h-[72px] items-center gap-4 border-t border-line bg-surface px-6 py-4">
        <p role="status" className="me-auto text-sm text-muted">
          {said}
        </p>
        {before ? (
          <button
            type="button"
            className="btn btn-quiet shrink-0"
            onClick={() => {
              setKeys({ ...withoutChanges(set, keys), ...before });
              setBefore(null);
            }}
          >
            Undo
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-quiet shrink-0"
            disabled={!isChanged(set, keys)}
            onClick={() => {
              setBefore(
                Object.fromEntries(
                  Object.entries(keys).filter(([name]) =>
                    name.startsWith(`${set}.`),
                  ),
                ),
              );
              setKeys(withoutChanges(set, keys));
              setSaid('');
            }}
          >
            Reset all
          </button>
        )}
      </div>
    </>
  );
}

export default function KeysDialog({
  set,
  onClose,
}: {
  /** Closed without one */
  set: KeySet | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={!!set}
      onClose={onClose}
      title={set === 'player' ? 'Player shortcuts' : 'Reader shortcuts'}
    >
      {set && <Keys key={set} set={set} />}
    </Dialog>
  );
}
