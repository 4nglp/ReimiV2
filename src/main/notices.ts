import {
  BrowserWindow,
  Notification,
  app,
  ipcMain,
  nativeImage,
} from 'electron';

/** What the page wants Windows to show */
export type SystemNotice = {
  id: string;
  title: string;
  text: string;
  /** A `data:` address */
  picture?: string;
  /** Without a sound */
  quiet: boolean;
};

/** The same as `appId` in `package.json`, which the shortcut has */
const APP_ID = 'reimi.xxx';
/** So many can still be clicked where Windows lists them. */
const MOST = 30;

/**
 * Shows notifications through the system. A click brings the app to the front
 * and tells the page which one it was.
 */
export default function keepNotices(getWindow: () => BrowserWindow | null) {
  // Without it Windows doesn't know whose they are, and shows none.
  if (process.platform === 'win32') {
    app.setAppUserModelId(app.isPackaged ? APP_ID : process.execPath);
  }
  // Those that are let go of can't be clicked any more.
  const shown = new Map<string, Notification>();
  const drop = (id: string) => {
    shown.get(id)?.close();
    shown.delete(id);
  };

  ipcMain.handle('notice', (_, notice: SystemNotice) => {
    if (!Notification.isSupported()) return false;
    const { id, title, text, picture, quiet } = notice;
    drop(id);
    const one = new Notification({
      title,
      body: text,
      silent: quiet,
      icon: picture ? nativeImage.createFromDataURL(picture) : undefined,
    });
    one.on('click', () => {
      shown.delete(id);
      const window = getWindow();
      if (!window) return;
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
      window.webContents.send('notice-opened', id);
    });
    one.on('failed', (__, error) => console.error('No notification:', error));
    shown.set(id, one);
    if (shown.size > MOST) drop([...shown.keys()][0]);
    one.show();
    return true;
  });
  ipcMain.on('drop-notices', (_, ids: string[]) => ids.forEach(drop));
}
