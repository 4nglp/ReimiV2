import { BrowserWindow, app, ipcMain } from 'electron';
import log from 'electron-log';
import { autoUpdater } from 'electron-updater';

/** How far it is with looking for a newer version */
export type UpdateState = {
  /** `never` where it can't be updated, as in development */
  status:
    | 'idle'
    | 'never'
    | 'checking'
    | 'current'
    | 'downloading'
    | 'ready'
    | 'failed';
  /** The newer one */
  version?: string;
  /** 0 to 100, while it downloads */
  percent?: number;
  /** When it last looked */
  at?: number;
};

const EVERY = 4 * 60 * 60_000;

/**
 * Looks for a newer version on GitHub now and then, and downloads it. It is
 * put in when the app is closed, or at once when the page asks for that.
 */
export default function keepUpdated(getWindow: () => BrowserWindow | null) {
  let state: UpdateState = { status: 'idle' };
  const set = (next: UpdateState) => {
    state = next;
    getWindow()?.webContents.send('update', state);
  };
  ipcMain.handle('update-state', () => state);

  if (!app.isPackaged && !autoUpdater.forceDevUpdateConfig) {
    state = { status: 'never' };
    return;
  }

  const look = async () => {
    // One that is there or on its way needs no second look.
    if (['checking', 'downloading', 'ready'].includes(state.status)) return;
    set({ status: 'checking' });
    try {
      await autoUpdater.checkForUpdates();
    } catch {
      // It was said through 'error' already.
    }
  };

  log.transports.file.level = 'info';
  autoUpdater.logger = log;
  autoUpdater.on('update-not-available', () =>
    set({ status: 'current', at: Date.now() }),
  );
  autoUpdater.on('update-available', ({ version }) =>
    set({ status: 'downloading', version, percent: 0 }),
  );
  autoUpdater.on('download-progress', ({ percent }) => {
    const now = Math.floor(percent);
    if (state.status === 'downloading' && now !== state.percent) {
      set({ ...state, percent: now });
    }
  });
  autoUpdater.on('update-downloaded', ({ version }) =>
    set({ status: 'ready', version }),
  );
  autoUpdater.on('error', () => set({ status: 'failed' }));

  ipcMain.on('look-for-update', look);
  ipcMain.on('install-update', () => {
    // Without the installer's window, and opens the app again
    if (state.status === 'ready') autoUpdater.quitAndInstall(true, true);
  });
  look();
  setInterval(look, EVERY);
}
