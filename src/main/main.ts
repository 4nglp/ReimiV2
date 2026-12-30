/* eslint global-require: off, no-console: off, promise/always-return: off */

/**
 * This module executes inside of electron's main process. You can start
 * electron renderer process from here and communicate with the other processes
 * through IPC.
 *
 * When running `npm run build` or `npm run build:main`, this file is compiled to
 * `./src/main.js` using webpack. This gives us some performance wins.
 */

import path from 'path';
import {
  app,
  BrowserWindow,
  shell,
  ipcMain,
  net,
  protocol,
  session,
} from 'electron';
import connectDiscord from './discord';
import startFastDNS from './dns';
import keepDownloads, { DOWNLOAD_SCHEME } from './downloads';
import takeLinks from './links';
import MenuBuilder from './menu';
import keepNotices from './notices';
import keepPosters, { POSTER_SCHEME } from './posters';
import letSignIn from './signIn';
import keepUpdated from './updates';
import { resolveHtmlPath } from './util';
import videoFile from './videoFile';

// `reimi-video://file/?of=<address>` is that video, brought by `videoFile`.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'reimi-video',
    privileges: { standard: true, secure: true, stream: true },
  },
  { scheme: POSTER_SCHEME, privileges: { standard: true, secure: true } },
  // The reader brings saved pages with `fetch`, like any others.
  {
    scheme: DOWNLOAD_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;

const isFirst = takeLinks(() => mainWindow);
if (!isFirst) app.quit();
else {
  keepUpdated(() => mainWindow);
  keepNotices(() => mainWindow);
}

/** The app's "Application ID" on discord.com/developers. It isn't a secret. */
const DISCORD_ID = '1361093911057273052';
const showOnDiscord = connectDiscord(DISCORD_ID);
ipcMain.on('discord', (_, activity) => showOnDiscord(activity));

ipcMain.on('ipc-example', async (event, arg) => {
  const msgTemplate = (pingPong: string) => `IPC test: ${pingPong}`;
  console.log(msgTemplate(arg));
  event.reply('ipc-example', msgTemplate('pong'));
});

if (process.env.NODE_ENV === 'production') {
  const sourceMapSupport = require('source-map-support');
  sourceMapSupport.install();
}

const isDebug =
  process.env.NODE_ENV === 'development' || process.env.DEBUG_PROD === 'true';

if (isDebug) {
  // The console opens with F12 only, not by itself.
  require('electron-debug')({ showDevTools: false });
}

const installExtensions = async () => {
  const installer = require('electron-devtools-installer');
  const forceDownload = !!process.env.UPGRADE_EXTENSIONS;
  const extensions = ['REACT_DEVELOPER_TOOLS'];

  return installer
    .default(
      extensions.map((name) => installer[name]),
      forceDownload,
    )
    .catch(console.log);
};

const createWindow = async () => {
  if (isDebug) {
    await installExtensions();
  }

  const RESOURCES_PATH = app.isPackaged
    ? path.join(process.resourcesPath, 'assets')
    : path.join(__dirname, '../../assets');

  const getAssetPath = (...paths: string[]): string => {
    return path.join(RESOURCES_PATH, ...paths);
  };

  mainWindow = new BrowserWindow({
    show: false,
    width: 1024,
    height: 728,
    backgroundColor: '#000000',
    icon: getAssetPath('icon.png'),
    webPreferences: {
      webSecurity: false,
      preload: app.isPackaged
        ? path.join(__dirname, 'preload.js')
        : path.join(__dirname, '../../.erb/dll/preload.js'),
    },
  });

  mainWindow.setMenuBarVisibility(false);

  // Before the page is drawn: maximized afterwards, the opening animation would
  // begin in the corner of the window and then jump to its middle.
  if (process.env.START_MINIMIZED) {
    mainWindow.minimize();
  } else {
    mainWindow.maximize();
    mainWindow.show();
  }

  mainWindow.loadURL(resolveHtmlPath('index.html'));

  // Reloading the page leaves it no time to say so itself.
  mainWindow.webContents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) showOnDiscord(null);
  });

  mainWindow.on('closed', () => {
    showOnDiscord(null);
    mainWindow = null;
  });

  const menuBuilder = new MenuBuilder(mainWindow);
  menuBuilder.buildMenu();

  // Open urls in the user's browser
  mainWindow.webContents.setWindowOpenHandler((edata) => {
    shell.openExternal(edata.url);
    return { action: 'deny' };
  });
};

/**
 * Add event listeners...
 */

app.on('window-all-closed', () => {
  // Respect the OSX convention of having the application in memory even
  // after all windows have been closed
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

/**
 * AniZone only gives the next page of a list to the visitor who has the first
 * one, which it knows by its cookie. Coming from our page, that would neither
 * be kept nor sent.
 */
const keepAniZoneCookies = (address: string) =>
  // There is only one such listener, so this replaces the one before.
  session.defaultSession.webRequest.onHeadersReceived(
    { urls: [`${address}/*`] },
    ({ responseHeaders = {} }, callback) =>
      callback({
        responseHeaders: Object.fromEntries(
          Object.entries(responseHeaders).map(([name, values]) => [
            name,
            name.toLowerCase() === 'set-cookie'
              ? values.map(
                  (cookie) =>
                    `${cookie.replace(/;\s*(?:samesite=\w+|secure)/gi, '')}; SameSite=None; Secure`,
                )
              : values,
          ]),
        ),
      }),
  );

app
  .whenReady()
  .then(() => {
    if (!isFirst) return;
    startFastDNS();
    keepPosters();
    keepDownloads();
    letSignIn();
    session.defaultSession.webRequest.onBeforeSendHeaders(
      {
        urls: ['*://*.mp4upload.com/*'],
      },
      (details, callback) => {
        const url = new URL(details.url);

        // Handle mp4upload.com
        if (url.hostname.includes('mp4upload.com')) {
          details.requestHeaders['Referer'] = 'https://www.mp4upload.com/';
        }

        callback({ cancel: false, requestHeaders: details.requestHeaders });
      },
    );

    keepAniZoneCookies('https://anizone.to');
    ipcMain.on('anizone-address', (_event, address) => {
      if (/^https:\/\/[a-z\d.-]+$/.test(String(address))) {
        keepAniZoneCookies(address);
      }
    });

    protocol.handle('reimi-video', async ({ url, headers }) => {
      const address = new URL(url).searchParams.get('of') ?? '';
      if (!/^https?:/.test(address)) return new Response(null, { status: 400 });
      try {
        return await videoFile(address, headers.get('range'), (part, init) =>
          net.fetch(part, init),
        );
      } catch (error) {
        console.error(error);
        return new Response(null, { status: 502 });
      }
    });

    createWindow();
    app.on('activate', () => {
      if (mainWindow === null) createWindow();
    });
  })
  .catch(console.log);
