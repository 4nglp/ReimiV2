import { useEffect } from 'react';
import type { UpdateState } from '../../main/updates';
import { version } from './changes';
import { dropNotices, notify } from './notices';
import createSignal from './signal';

export const update = createSignal<UpdateState>({ status: 'idle' });

const ipc = () => window.electron?.ipcRenderer;

export const lookForUpdate = () => ipc()?.sendMessage('look-for-update');
/** Closes the app, and opens the new one */
export const installUpdate = () => ipc()?.sendMessage('install-update');

/** Mounted once: how far it is, and a notification once one can be put in */
export function useUpdates() {
  useEffect(() => {
    // Of the version that this one may be
    dropNotices(({ kind }) => kind === 'update');
    let told = '';
    const take = (state: UpdateState) => {
      update.set(state);
      if (state.status !== 'ready' || told === state.version) return;
      told = state.version ?? '';
      notify({
        id: 'update',
        kind: 'update',
        title: `Reimi ${state.version}`,
        note: 'Update',
        text: `It is ready to replace ${version}. Update now in Settings, or it does so when you close Reimi.`,
        path: '/settings?to=about',
      });
    };
    const stop = ipc()?.on('update', (state) => take(state as UpdateState));
    ipc()
      ?.invoke('update-state')
      .then((state) => state && take(state as UpdateState))
      .catch(console.error);
    return stop;
  }, []);
}
