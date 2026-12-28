import { useEffect, useState } from 'react';
import { originOf } from './addresses';
import { stills } from './store';
import { isShahiid } from '../ext/shahiid';
import { findStill } from '../sources/anime';

const DAY = 24 * 60 * 60 * 1000;
/** Having none is asked again sooner: new episodes get theirs later */
const KEEP = { found: 30 * DAY, none: DAY };
const MAX_KEPT = 800;
const AT_ONCE = 6;

const kept = (path: string) => {
  const hit = stills.get()[path];
  if (!hit) return undefined;
  const fresh = Date.now() - hit.at < (hit.url ? KEEP.found : KEEP.none);
  return fresh ? hit.url : undefined;
};

/* Each takes a few requests, so only what is still on screen is looked up. */

type Job = { path: string; wanted: () => boolean; done: (url: string) => void };
let waiting: Job[] = [];
let busy = 0;
const inFlight = new Map<string, Promise<string>>();

function look(path: string): Promise<string> {
  const known = kept(path);
  if (known !== undefined) return Promise.resolve(known);
  const pending = inFlight.get(path);
  if (pending) return pending;
  const request = findStill(path)
    .then((url) => {
      stills.update((all) =>
        Object.fromEntries(
          [
            [path, { at: Date.now(), url }] as const,
            ...Object.entries(all).filter(([other]) => other !== path),
          ].slice(0, MAX_KEPT),
        ),
      );
      return url;
    })
    .catch((error) => {
      console.error(error);
      return '';
    })
    .finally(() => inFlight.delete(path));
  inFlight.set(path, request);
  return request;
}

function work() {
  waiting = waiting.filter(({ wanted }) => wanted());
  while (busy < AT_ONCE && waiting.length) {
    const { path, done } = waiting.shift()!;
    busy += 1;
    look(path)
      .then(done)
      .finally(() => {
        busy -= 1;
        work();
      });
  }
}

/** Shahiid gives its series' cover for every episode */
const needsStill = (path: string, pictureURL: string) =>
  isShahiid(path) &&
  !path.startsWith('shahiid:movie:') &&
  (!pictureURL || pictureURL.includes(`${originOf('shahiid')}/`));

/**
 * The picture of an episode: the one given, unless that is only a cover. Then
 * it is looked up once `visible`, and is empty until the answer is in.
 */
export function useStill(path: string, pictureURL: string, visible = true) {
  const needed = needsStill(path, pictureURL);
  const [answer, setAnswer] = useState(() => ({ path, url: kept(path) }));
  const url = answer.path === path ? answer.url : kept(path);
  const missing = needed && visible && url === undefined;

  useEffect(() => {
    if (!missing) return undefined;
    let active = true;
    waiting.push({
      path,
      wanted: () => active,
      done: (found) => active && setAnswer({ path, url: found }),
    });
    work();
    return () => {
      active = false;
    };
  }, [missing, path]);

  if (!needed) return { src: pictureURL, pending: false };
  // `Cover` shows what follows the `#` if the picture is gone.
  const cover = pictureURL.split('#').pop();
  return {
    src: url ? `${url}#${cover}` : pictureURL,
    pending: url === undefined,
  };
}
