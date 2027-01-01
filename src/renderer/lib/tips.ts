import { say, sayUndo } from '../components/ui/Toast';
import { CloudError, askCloud, hasCloud } from './cloud';
import { entryAt } from './entryLink';
import { load } from './load';
import { online } from './online';
import { Found, coverFrom, problemOf, readTips } from './people';
import createSignal from './signal';
import { SeriesItem, cloudUser } from './store';
import { suitable } from '../ext/atsumaru';

/** Something a friend recommends */
export type Tip = {
  id: number;
  title: string;
  path: string;
  coverURL: string;
  username: string;
  name: string;
  fresh: boolean;
  /** What they wrote with it, if anything */
  note: string;
};

/** Asked for while the app is open, never kept on the computer */
export const tips = createSignal<Tip[]>([]);

const atsumaruId = (path: string) =>
  path.match(/^\/atsumaru\/manga\/(.+)$/)?.[1];

/** Those for everyone: whoever is sent one may be young. */
async function forAll<T extends { path: string }>(all: T[]) {
  const ids = [
    ...new Set(all.flatMap(({ path }) => atsumaruId(path) ?? [])),
  ].sort();
  if (!ids.length) return all;
  const fine = await load(`suitable:${ids}`, () => suitable(ids)).catch(
    () => new Set<string>(),
  );
  return all.filter(({ path }) => {
    const id = atsumaruId(path);
    return !id || fine.has(id);
  });
}

/** Raised with every change here, as an answer from before it is out of date */
let changes = 0;

export async function lookForTips() {
  const user = cloudUser.get();
  if (!hasCloud || !user || user.expired) {
    tips.set([]);
    return;
  }
  if (!online.get()) return;
  const before = changes;
  try {
    const rows = await askCloud<unknown>('/rest/v1/rpc/my_tips', {});
    const all = await forAll(readTips(rows));
    if (before === changes && cloudUser.get()?.id === user.id) tips.set(all);
  } catch (error) {
    // The database may not know of them yet.
    if (problemOf(error) !== 'missing') console.error(error);
  }
}

export type Offer = Omit<Tip, 'id' | 'username' | 'name'> & {
  ids: number[];
  names: string[];
};

/** One that several friends recommend is there once. */
export function offersOf(all: Tip[]) {
  const byPath = new Map<string, Offer>();
  all.forEach(({ id, name, fresh, note, title, path, coverURL }) => {
    const known = byPath.get(path);
    if (known) {
      known.ids.push(id);
      if (!known.names.includes(name)) known.names.push(name);
      known.fresh ||= fresh;
      known.note ||= note;
    } else {
      byPath.set(path, {
        title,
        path,
        coverURL,
        fresh,
        note,
        ids: [id],
        names: [name],
      });
    }
  });
  return [...byPath.values()];
}

async function drop(ids: number[], away: boolean) {
  changes += 1;
  try {
    await Promise.all(
      ids.map((tip) => askCloud('/rest/v1/rpc/drop_tip', { tip, away })),
    );
  } catch (error) {
    console.error(error);
    say("That didn't work. Try again in a minute.");
  }
  await lookForTips();
}

export function putAway({ ids }: Offer) {
  tips.set(tips.get().filter(({ id }) => !ids.includes(id)));
  const done = drop(ids, true);
  sayUndo('Recommendation removed', () => {
    done.then(() => drop(ids, false)).catch(console.error);
  });
}

/** With a few words, if there are any. What went wrong, or nothing */
export async function recommend(friend: Found, item: SeriesItem, note = '') {
  const path = entryAt(item.path);
  const words = note.trim();
  if (!path) return "This title can't be recommended.";
  try {
    if (!(await forAll([{ path }])).length) {
      return "This title is for adults, or that couldn't be checked, so it can't be recommended.";
    }
    await askCloud('/rest/v1/rpc/recommend', {
      wanted: friend.username,
      title: item.title.slice(0, 200),
      path,
      cover: coverFrom(item.posterURL) ?? null,
      ...(words && { note: words }),
    });
    return '';
  } catch (error) {
    console.error(error);
    if (error instanceof CloudError && error.message.includes('54000')) {
      return 'You recommended 50 titles today, which is the most.';
    }
    // The database may not know of messages yet.
    if (words && problemOf(error) === 'missing') {
      return "Messages can't be sent yet. It works without one.";
    }
    return "That didn't work. Try again in a minute.";
  }
}
