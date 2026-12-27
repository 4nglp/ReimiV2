/** @jest-environment node */
import { EventEmitter } from 'events';

const mockHandlers: Record<string, (...args: unknown[]) => unknown> = {};
const mockUpdater = Object.assign(new EventEmitter(), {
  checkForUpdates: jest.fn(() => Promise.resolve(null)),
  quitAndInstall: jest.fn(),
});
const mockApp = { isPackaged: true };
const mockTransports = { file: { level: '' } };
jest.mock('electron-updater', () => ({ autoUpdater: mockUpdater }));
jest.mock('electron-log', () => ({ transports: mockTransports }));
jest.mock('electron', () => ({
  app: mockApp,
  ipcMain: {
    handle: (name: string, run: () => unknown) => {
      mockHandlers[name] = run;
    },
    on: (name: string, run: () => unknown) => {
      mockHandlers[name] = run;
    },
  },
}));

const sent: unknown[] = [];
const getWindow = () =>
  ({
    webContents: { send: (_: string, state: unknown) => sent.push(state) },
  }) as never;

const begin = () => {
  jest.useFakeTimers();
  jest.isolateModules(() => {
    // eslint-disable-next-line global-require
    require('../main/updates').default(getWindow);
  });
};
const state = () => mockHandlers['update-state']() as { status: string };

beforeEach(() => {
  mockUpdater.removeAllListeners();
  mockUpdater.checkForUpdates.mockClear();
  mockUpdater.quitAndInstall.mockClear();
  mockApp.isPackaged = true;
  sent.length = 0;
});
afterEach(() => jest.useRealTimers());

test('from looking to being ready, and only then it is put in', () => {
  begin();
  expect(state().status).toBe('checking');
  mockUpdater.emit('update-available', { version: '9.0.0' });
  mockUpdater.emit('download-progress', { percent: 41.2 });
  mockUpdater.emit('download-progress', { percent: 41.9 });
  expect(state()).toEqual({
    status: 'downloading',
    version: '9.0.0',
    percent: 41,
  });
  // The same percent isn't said twice.
  expect(sent).toHaveLength(3);
  mockHandlers['install-update']();
  expect(mockUpdater.quitAndInstall).not.toHaveBeenCalled();
  mockUpdater.emit('update-downloaded', { version: '9.0.0' });
  mockHandlers['install-update']();
  expect(mockUpdater.quitAndInstall).toHaveBeenCalledWith(true, true);
});

test('it looks again by itself, and when asked, but not while it does', () => {
  begin();
  mockHandlers['look-for-update']();
  expect(mockUpdater.checkForUpdates).toHaveBeenCalledTimes(1);
  mockUpdater.emit('update-not-available');
  expect(state().status).toBe('current');
  mockHandlers['look-for-update']();
  expect(mockUpdater.checkForUpdates).toHaveBeenCalledTimes(2);
  mockUpdater.emit('error', new Error('offline'));
  expect(state().status).toBe('failed');
  jest.advanceTimersByTime(4 * 60 * 60_000);
  expect(mockUpdater.checkForUpdates).toHaveBeenCalledTimes(3);
});

test('never in development', () => {
  mockApp.isPackaged = false;
  begin();
  expect(state().status).toBe('never');
  expect(mockUpdater.checkForUpdates).not.toHaveBeenCalled();
});
