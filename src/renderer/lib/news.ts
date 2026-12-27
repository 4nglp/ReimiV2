import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { say } from '../components/ui/Toast';
import { Known, circle, lookAround, setSeen } from './circle';
import { askCloud } from './cloud';
import { problemOf } from './people';
import { news } from './presence';
import { cloudUser } from './store';
import { Tip, lookForTips, tips } from './tips';

const newIn = <T extends { fresh: boolean }>(all: T[] = []) =>
  all.filter(({ fresh }) => fresh);

/** How many followers and recommendations weren't seen yet */
export const useNewCount = () =>
  newIn(circle.use()?.people).length + newIn(tips.use()).length;

/** "Mika followed you, and Odlan recommends Frieren" */
export function newsText(
  followers: Pick<Known, 'name'>[],
  offers: Pick<Tip, 'name' | 'title'>[],
) {
  const parts: string[] = [];
  if (followers.length === 1 && offers.length === 1) {
    const [{ name }] = followers;
    const [offer] = offers;
    if (name === offer.name) {
      return `${name} followed you and recommends ${offer.title}`;
    }
  }
  if (followers.length === 1) parts.push(`${followers[0].name} followed you`);
  else if (followers.length) {
    parts.push(`${followers.length} people followed you`);
  }
  if (offers.length === 1) {
    parts.push(`${offers[0].name} recommends ${offers[0].title}`);
  } else if (offers.length) {
    parts.push(`friends recommend ${offers.length} titles`);
  }
  const text = parts.join(', and ');
  return text && text[0].toUpperCase() + text.slice(1);
}

/** Said once each while the app is open */
const told = new Set<string>();

const TOGETHER = 1_200;

/** Nothing pops up over what is watched or read. */
const isBusy = (pathname: string) =>
  pathname.startsWith('/es/') || pathname.split('/')[2] === 'read';

/** Mounted once: says who followed, and what friends recommend */
export function useNews() {
  const user = cloudUser.use();
  const id = user && !user.expired ? user.id : '';
  const mark = news.use();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const people = circle.use()?.people;
  const offers = tips.use();

  useEffect(() => {
    told.clear();
    tips.set([]);
  }, [id]);
  useEffect(() => {
    if (!mark) return;
    lookForTips();
    lookAround();
  }, [mark, id]);

  useEffect(() => {
    if (isBusy(pathname)) return undefined;
    const isNew = (key: string) => !told.has(key);
    const followers = newIn(people).filter((one) => isNew(one.username));
    const titles = newIn(offers).filter((one) => isNew(String(one.id)));
    if (!followers.length && !titles.length) return undefined;
    // Both are asked for at once, and one message would replace the other.
    const timer = setTimeout(() => {
      followers.forEach((one) => told.add(one.username));
      titles.forEach((one) => told.add(String(one.id)));
      // The page shows them itself.
      if (pathname === '/people') return;
      say(newsText(followers, titles), {
        label: 'See',
        run: () => navigate('/people'),
      });
    }, TOGETHER);
    return () => clearTimeout(timer);
  }, [people, offers, pathname, navigate]);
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
