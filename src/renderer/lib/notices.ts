import createSignal from './signal';
import { Notice, notices } from './store';

/* What the bell lists, and what slides in at the bottom right for a moment */

const MOST = 50;

/** Those that weren't shown yet, the oldest first */
export const alerts = createSignal<Notice[]>([]);

type News = Omit<Notice, 'at' | 'seen'>;

const made = (news: News): Notice => ({ ...news, at: Date.now(), seen: false });

/** Where Windows shows them instead (`lib/systemNotices.ts`) */
export const passOn: {
  /** Whether it did */
  show?: (notice: Notice) => Promise<boolean>;
  drop?: (ids: string[]) => void;
} = {};

const slideIn = (notice: Notice) =>
  alerts.set([...alerts.get().filter(({ id }) => id !== notice.id), notice]);

/** Slides in without being kept, for what stands for several */
export function alertOf(news: News) {
  const notice = made(news);
  if (!passOn.show) {
    slideIn(notice);
    return;
  }
  passOn
    .show(notice)
    .catch((error) => {
      console.error(error);
      return false;
    })
    .then((isShown) => isShown || slideIn(notice))
    .catch(console.error);
}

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
  const seen = notices.get().filter(fresh);
  if (!seen.length) return;
  passOn.drop?.(seen.map(({ id }) => id));
  notices.update((all) =>
    all.map((one) => (fresh(one) ? { ...one, seen: true } : one)),
  );
}

export function dropNotices(which: (notice: Notice) => boolean = () => true) {
  const gone = notices.get().filter(which);
  if (gone.length) {
    passOn.drop?.(gone.map(({ id }) => id));
    notices.update((all) => all.filter((one) => !which(one)));
  }
  alerts.set(alerts.get().filter((one) => !which(one)));
}

/** Nothing slides in over what is watched or read. */
export const isBusy = (pathname: string) =>
  pathname.startsWith('/es/') ||
  pathname === '/year' ||
  pathname.split('/')[2] === 'read';
