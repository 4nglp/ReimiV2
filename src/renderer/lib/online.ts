import createSignal from './signal';
import { downloads } from './store';
import { safeDecode } from './text';

/** Any answer from any of them means that there is a connection. */
const HOSTS = [
  'https://1.1.1.1/cdn-cgi/trace',
  'https://8.8.8.8/',
  'https://graphql.anilist.co/',
  'https://cdn.atsu.moe/',
  'https://www.gstatic.com/generate_204',
];
const TIMEOUT = 6000;
/** Between two checks while something keeps failing */
const PAUSE = 5000;
/** How often it looks whether the connection is back */
const EVERY = 8000;

/** Whether the internet can be reached */
export const online = createSignal(navigator.onLine);

async function answers(url: string) {
  const request = new AbortController();
  const timer = setTimeout(() => request.abort(), TIMEOUT);
  try {
    await fetch(url, {
      mode: 'no-cors',
      cache: 'no-store',
      signal: request.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

let checking: Promise<boolean> | undefined;
let checkedAt = 0;

async function look() {
  const found = await Promise.any(HOSTS.map(answers)).then(
    () => true,
    () => false,
  );
  checkedAt = Date.now();
  if (online.get() !== found) online.set(found);
  return found;
}

/**
 * Windows only knows whether there is a network, which may lead nowhere, and
 * can be late to notice one. So this asks a few places, whatever Windows says,
 * and it takes all of them to fail.
 */
export function checkOnline() {
  checking ??= look().finally(() => {
    checking = undefined;
  });
  return checking;
}

/** For when something couldn't be loaded: is it that site, or all of them? */
export function doubt() {
  if (online.get() && Date.now() - checkedAt > PAUSE) checkOnline();
}

/** Call once. Keeps `online` right while the app is open. */
export function watchConnection() {
  const check = () => {
    checkOnline();
  };
  const timer = setInterval(() => {
    if (!online.get()) check();
  }, EVERY);
  window.addEventListener('online', check);
  window.addEventListener('offline', check);
  check();
  return () => {
    clearInterval(timer);
    window.removeEventListener('online', check);
    window.removeEventListener('offline', check);
  };
}

/** Settles once there is a connection */
export const whenOnline = () =>
  new Promise<void>((resolve) => {
    if (online.get()) {
      resolve();
      return;
    }
    const stop = online.subscribe(() => {
      if (!online.get()) return;
      stop();
      resolve();
    });
  });

const OWN = /^(?:favorites|category|downloads|settings|profile|year)?$/;

/** Whether a page has something to show without a connection */
export function opensOffline(path: string) {
  if (!path.startsWith('/')) return false;
  const [, first = '', kind, ...rest] = path.split(/[?#]/)[0].split('/');
  if (OWN.test(first)) return true;
  const [title = '', chapter = ''] = rest.map(safeDecode);
  const chapters = downloads.get()[`${first}/${title}`]?.chapters;
  if (!chapters) return false;
  return kind === 'manga' || (kind === 'read' && !!chapters[chapter]);
}
