import { Prefs, ReaderView, prefs, views } from './store';

/*
 * How a title is read. Manhwa and manhua are one long strip, and manga goes
 * from right to left, so each opens the way it was made, unless something
 * else was chosen for it.
 */

export type Shown = Pick<Prefs, 'mode' | 'fit' | 'forward'>;

const madeFor = (type = ''): ReaderView => {
  if (/manhwa|manhua|webtoon/i.test(type)) {
    return { mode: 'strip', forward: 'right' };
  }
  return /manga|one.?shot|doujin/i.test(type) ? { forward: 'left' } : {};
};

export function viewFor(
  type: string | undefined,
  own: ReaderView | undefined,
  { mode, fit, forward, fitToType }: Shown & Pick<Prefs, 'fitToType'>,
): Shown {
  const usual = { mode, fit, forward };
  return fitToType ? { ...usual, ...madeFor(type), ...own } : usual;
}

/** `key` as in `progress`; the type is known once its page is */
export function useReaderView(key: string, type?: string) {
  const all = prefs.use();
  return viewFor(type, views.use()[key], all);
}

/** For this title only, or for all of them if they are to be alike */
export function changeView(key: string, change: ReaderView) {
  if (prefs.get().fitToType) {
    views.update((all) => ({ ...all, [key]: { ...all[key], ...change } }));
  } else prefs.update((all) => ({ ...all, ...change }));
}
