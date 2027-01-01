import { useEffect } from 'react';
import { circle, inCircle, isFriend, lookAround, setSeen } from './circle';
import { askCloud } from './cloud';
import { dropNotices, notify } from './notices';
import { problemOf } from './people';
import { Doing, arrivals, around, news } from './presence';
import { cloudUser, notices, prefs } from './store';
import { lookForTips, tips } from './tips';

const newIn = <T extends { fresh: boolean }>(all: T[] = []) =>
  all.filter(({ fresh }) => fresh);

/** How many followers and recommendations weren't seen yet */
export const useNewCount = () =>
  newIn(circle.use()?.people).length + newIn(tips.use()).length;

const HOUR = 60 * 60_000;
/** Who comes and goes is only said once in a while. */
const ONLINE_AGAIN = HOUR / 2;
/** One that was never looked at is still new after a restart. */
const NEW_AGAIN = 7 * 24 * HOUR;

/** Whether it was said within that time */
const wasSaid = (id: string, within: number) =>
  notices.get().some((one) => one.id === id && Date.now() - one.at < within);

/** "Online, watching Frieren, Episode 5" */
export const onlineAs = (doing?: Doing | null) =>
  doing
    ? `Online, ${doing.kind} ${[doing.title, doing.note].filter(Boolean).join(', ')}`
    : 'Is online now';

/** Mounted once: who came online or followed, and what friends recommend */
export function useNews() {
  const user = cloudUser.use();
  const id = user && !user.expired ? user.id : '';
  const mark = news.use();
  const people = circle.use()?.people;
  const offers = tips.use();

  useEffect(() => {
    tips.set([]);
    // Another account has other friends.
    dropNotices((one) => !!one.user && one.user !== id);
  }, [id]);
  useEffect(() => {
    if (!mark) return;
    lookForTips();
    lookAround();
  }, [mark, id]);

  useEffect(
    () =>
      arrivals.subscribe(() => {
        if (!prefs.get().notifyOnline) return;
        arrivals.get().forEach((username) => {
          const known = inCircle(circle.get()?.people, username);
          const key = `online:${username}`;
          if (!known || !isFriend(known) || wasSaid(key, ONLINE_AGAIN)) return;
          notify({
            id: key,
            kind: 'online',
            title: known.name,
            text: onlineAs(around.get().get(username)),
            path: `/people/${username}`,
            username,
            user: id,
          });
        });
      }),
    [id],
  );

  useEffect(() => {
    if (!id) return;
    newIn(people).forEach(({ username, name, follows }) => {
      const key = `follow:${username}`;
      if (wasSaid(key, NEW_AGAIN)) return;
      notify({
        id: key,
        kind: 'follow',
        title: name,
        text: follows
          ? 'Followed you back, so you are friends'
          : 'Followed you',
        path: `/people/${username}`,
        username,
        user: id,
      });
    });
  }, [people, id]);

  useEffect(() => {
    if (!id) return;
    newIn(offers).forEach((offer) => {
      const key = `tip:${offer.id}`;
      if (wasSaid(key, NEW_AGAIN)) return;
      notify({
        id: key,
        kind: 'tip',
        title: offer.title,
        text: offer.note
          ? `${offer.name}: ${offer.note}`
          : `${offer.name} recommends it to you`,
        path: offer.path,
        coverURL: offer.coverURL,
        user: id,
      });
    });
  }, [offers, id]);
}

/** Once they were on the screen */
export async function markSeen() {
  try {
    await askCloud('/rest/v1/rpc/news_seen', {});
    setSeen();
    tips.set(tips.get().map((one) => ({ ...one, fresh: false })));
  } catch (error) {
    if (problemOf(error) !== 'missing') console.error(error);
  }
}
