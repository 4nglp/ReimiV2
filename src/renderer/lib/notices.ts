import createSignal from './signal';
import { Notice, notices } from './store';

/* What the bell lists, and what slides in at the bottom right for a moment */

const MOST = 50;

/** Those that weren't shown yet, the oldest first */
export const alerts = createSignal<Notice[]>([]);

type News = Omit<Notice, 'at' | 'seen'>;

const made = (news: News): Notice => ({ ...news, at: Date.now(), seen: false });

/** Slides in without being kept, for what stands for several */
export const alertOf = (news: News) =>
  alerts.set([...alerts.get().filter(({ id }) => id !== news.id), made(news)]);

export const dismiss = (id: string) =>
  alerts.set(alerts.get().filter((one) => one.id !== id));

/** One with the same `id` takes the place of the one before. */
export function notify(news: News, slides = true) {
  notices.update((all) =>
    [made(news), ...all.filter(({ id }) => id !== news.id)].slice(0, MOST),
  );
  if (slides) alertOf(news);
}

/** All of them, or those that `which` picks */
export function seeNotices(which: (notice: Notice) => boolean = () => true) {
  const fresh = (one: Notice) => !one.seen && which(one);
  if (!notices.get().some(fresh)) return;
  notices.update((all) =>
    all.map((one) => (fresh(one) ? { ...one, seen: true } : one)),
  );
}

export function dropNotices(which: (notice: Notice) => boolean = () => true) {
  if (notices.get().some(which)) {
    notices.update((all) => all.filter((one) => !which(one)));
  }
  alerts.set(alerts.get().filter((one) => !which(one)));
}

/** Nothing slides in over what is watched or read. */
export const isBusy = (pathname: string) =>
  pathname.startsWith('/es/') ||
  pathname === '/year' ||
  pathname.split('/')[2] === 'read';
