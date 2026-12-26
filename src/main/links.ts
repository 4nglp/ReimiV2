import { BrowserWindow, app, ipcMain } from 'electron';

const SCHEME = 'reimi';

const linkIn = (args: string[]) =>
  args.find((arg) => arg.toLowerCase().startsWith(`${SCHEME}://`));

/**
 * Lets links to titles open the app. Windows starts it a second time with the
 * link, which that one hands to the one already open. The page asks for the
 * link and checks it (`lib/entryLink.ts`).
 *
 * False when this is the second one, which then has nothing left to do. Only
 * once installed: in development it would take the links from the real one.
 */
export default function takeLinks(getWindow: () => BrowserWindow | null) {
  let waiting = linkIn(process.argv);
  ipcMain.handle('take-link', () => {
    const link = waiting;
    waiting = undefined;
    return link;
  });
  if (!app.isPackaged) return true;
  if (!app.requestSingleInstanceLock()) return false;
  app.setAsDefaultProtocolClient(SCHEME);
  app.on('second-instance', (_, args) => {
    waiting = linkIn(args) ?? waiting;
    const window = getWindow();
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
    window.webContents.send('link');
  });
  return true;
}
