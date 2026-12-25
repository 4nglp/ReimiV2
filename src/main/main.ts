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
import { autoUpdater } from 'electron-updater';
import log from 'electron-log';
import connectDiscord from './discord';
import startFastDNS from './dns';
import MenuBuilder from './menu';
import keepPosters, { POSTER_SCHEME } from './posters';
import { resolveHtmlPath } from './util';
import videoFile from './videoFile';

const fs = require('fs');
const https = require('https');
const http = require('http');

// `reimi-video://file/?of=<address>` is that video, brought by `videoFile`.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'reimi-video',
    privileges: { standard: true, secure: true, stream: true },
  },
  { scheme: POSTER_SCHEME, privileges: { standard: true, secure: true } },
]);

ipcMain.handle(
  'download-chapter',
  async (_, { mangaTitle, chapterTitle, pages }) => {
    try {
      const sanitizeName = (name) =>
        name
          .replace(/[<>:"/\\|?*]/g, '_')
          .replace(/\s+/g, ' ')
          .trim();
      const downloadFolder = path.join(
        app.getPath('downloads'),
        'Reimi downloads',
        sanitizeName(mangaTitle),
        sanitizeName(chapterTitle),
      );
      await fs.promises.mkdir(downloadFolder, { recursive: true });
      const downloadImage = async (url, filepath) => {
        return new Promise((resolve, reject) => {
          const protocol = url.startsWith('https') ? https : http;
          const timeout = setTimeout(() => {
            reject(new Error('Download timeout'));
          }, 30000);

          protocol
            .get(url, (res) => {
              if (
                res.statusCode >= 300 &&
                res.statusCode < 400 &&
                res.headers.location
              ) {
                clearTimeout(timeout);
                return downloadImage(res.headers.location, filepath)
                  .then(resolve)
                  .catch(reject);
              }
              if (res.statusCode !== 200) {
                clearTimeout(timeout);
                return reject(new Error(`HTTP ${res.statusCode}`));
              }
              const fileStream = fs.createWriteStream(filepath);
              res.pipe(fileStream);
              fileStream.on('finish', () => {
                clearTimeout(timeout);
                fileStream.close(resolve);
              });
              fileStream.on('error', (err) => {
                clearTimeout(timeout);
                reject(err);
              });
            })
            .on('error', (err) => {
              clearTimeout(timeout);
              reject(err);
            });
        });
      };
      let successCount = 0;
      let failedCount = 0;
      const failedPages = [];
      const concurrentLimit = 3;
      for (let i = 0; i < pages.length; i += concurrentLimit) {
        const batch = pages.slice(i, i + concurrentLimit);
        const promises = batch.map(async (pageUrl, batchIndex) => {
          const pageIndex = i + batchIndex;
          try {
            let ext = path.extname(new URL(pageUrl).pathname);
            if (!ext || ext.length > 5) {
              ext = '.jpg';
            }
            const filename = `${String(pageIndex + 1).padStart(3, '0')}${ext}`;
            const filepath = path.join(downloadFolder, filename);
            if (fs.existsSync(filepath) && fs.statSync(filepath).size > 0) {
              successCount++;
              return;
            }
            await downloadImage(pageUrl, filepath);
            successCount++;
          } catch (error) {
            failedCount++;
            failedPages.push({
              index: pageIndex + 1,
              url: pageUrl,
              error: error.message,
            });
            console.error(`Failed to download page ${pageIndex + 1}:`, error);
          }
        });
        await Promise.allSettled(promises);
        if (i + concurrentLimit < pages.length) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
      const result = {
        success: true,
        totalPages: pages.length,
        successCount,
        failedCount,
        downloadPath: downloadFolder,
        failedPages: failedPages.length > 0 ? failedPages : undefined,
      };
      console.log(
        `Download completed for "${chapterTitle}": ${successCount}/${pages.length} pages successful`,
      );
      if (failedCount > 0) {
        console.warn(`${failedCount} pages failed to download`);
      }
      return result;
    } catch (error) {
      console.error('Download error:', error);
      return {
        success: false,
        error: error.message,
        totalPages: pages?.length || 0,
        successCount: 0,
        failedCount: pages?.length || 0,
      };
    }
  },
);

class AppUpdater {
  constructor() {
    log.transports.file.level = 'info';
    autoUpdater.logger = log;
    autoUpdater.checkForUpdatesAndNotify();
  }
}

let mainWindow: BrowserWindow | null = null;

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

  // Remove this if your app does not use auto updates
  // eslint-disable-next-line
  new AppUpdater();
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

app
  .whenReady()
  .then(() => {
    startFastDNS();
    keepPosters();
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

    // AniZone only gives the next page of a list to the visitor who has the
    // first one, which it knows by its cookie. Coming from our page, that
    // would neither be kept nor sent.
    session.defaultSession.webRequest.onHeadersReceived(
      { urls: ['https://anizone.to/*'] },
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
