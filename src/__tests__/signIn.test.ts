/** @jest-environment node */
import { createHash } from 'crypto';
import letSignIn from '../main/signIn';

const mockHandlers: Record<string, (...args: unknown[]) => unknown> = {};
const mockOpened: string[] = [];
jest.mock('electron', () => ({
  ipcMain: {
    handle: (name: string, run: () => void) => {
      mockHandlers[name] = run;
    },
    on: (name: string, run: () => void) => {
      mockHandlers[name] = run;
    },
  },
  shell: {
    openExternal: async (url: string) => {
      mockOpened.push(url);
    },
  },
  BrowserWindow: { fromWebContents: () => null },
}));

const PROJECT = 'https://abc.supabase.co';
const signIn = (project = PROJECT) =>
  mockHandlers['sign-in']({ sender: null }, project) as Promise<{
    code: string;
    verifier: string;
  } | null>;
const opened = async (n: number) => {
  while (mockOpened.length < n) {
    // eslint-disable-next-line no-await-in-loop, no-promise-executor-return
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  return new URL(mockOpened[n - 1]);
};

beforeAll(letSignIn);
beforeEach(() => {
  mockOpened.length = 0;
});

test('the code comes back from the browser, with what it was asked with', async () => {
  const waiting = signIn();
  const url = await opened(1);
  expect(url.origin + url.pathname).toBe(`${PROJECT}/auth/v1/authorize`);
  const back = url.searchParams.get('redirect_to')!;
  expect((await fetch(`${back}favicon.ico`)).status).toBe(404);
  expect(await (await fetch(`${back}?code=c1`)).text()).toContain('close this');
  const { code, verifier } = (await waiting)!;
  expect(code).toBe('c1');
  expect(createHash('sha256').update(verifier).digest('base64url')).toBe(
    url.searchParams.get('code_challenge'),
  );
});

test('it can be given up, refused, and started again', async () => {
  const first = signIn();
  await opened(1);
  const second = signIn();
  expect(await first).toBeNull();
  const back = (await opened(2)).searchParams.get('redirect_to')!;
  const refused = expect(second).rejects.toThrow('Refused');
  await fetch(`${back}?error=access_denied`);
  await refused;
  const third = signIn();
  await opened(3);
  mockHandlers['stop-sign-in']();
  expect(await third).toBeNull();
});

test('only Supabase is opened', async () => {
  await expect(signIn('https://abc.supabase.co.evil.com')).rejects.toThrow();
  await expect(signIn('http://abc.supabase.co')).rejects.toThrow();
  expect(mockOpened).toEqual([]);
});
