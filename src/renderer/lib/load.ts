import { useCallback, useEffect, useRef, useState } from 'react';
import { doubt, online } from './online';
import { homes } from './store';

const TTL = 10 * 60 * 1000;
const cache = new Map<string, { at: number; value: unknown }>();
const inFlight = new Map<string, Promise<unknown>>();

/** Results worth showing but not keeping, so the next visit tries again */
const incomplete = new WeakSet<object>();

export function markIncomplete<T extends object>(value: T) {
  incomplete.add(value);
  return value;
}

export const isIncomplete = (value: object) => incomplete.has(value);

export function peek<T>(key: string): T | undefined {
  const hit = cache.get(key);
  return hit && Date.now() - hit.at < TTL ? (hit.value as T) : undefined;
}

/** The sources' own pages: their banner and the first page of their list */
const IS_HOME = /^(pinned|featured|trending|popular):|^latest:[^/]+\/1$/;
const kept = new Map(Object.entries(homes.get()));

export function remember(key: string, value: unknown) {
  cache.set(key, { at: Date.now(), value });
  // An empty one more likely means that the site couldn't be read.
  if (!IS_HOME.test(key) || (Array.isArray(value) && !value.length)) return;
  kept.set(key, value);
  try {
    homes.set(Object.fromEntries(kept));
  } catch (error) {
    // No room left; it is only needed the next time the app opens.
    console.error(error);
  }
}

/** For what isn't so any more */
export const forget = (key: string) => cache.delete(key);

/** For a source that has to be asked again for all of its lists */
export function forgetLists(source: string) {
  const isList = (key: string) =>
    [
      `pinned:${source}`,
      `trending:${source}`,
      `popular:${source}`,
      `latest:${source}/`,
      `genre:${source}/`,
      `search:${source}:`,
    ].some((start) => key.startsWith(start));
  [cache, inFlight, kept].forEach((all) =>
    [...all.keys()].filter(isList).forEach((key) => all.delete(key)),
  );
  homes.set(Object.fromEntries(kept));
}

/** What is known, however old: only to show until the new one is here */
export const recall = <T>(key: string) =>
  peek<T>(key) ?? (kept.get(key) as T | undefined);

export function load<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const hit = peek<T>(key);
  if (hit !== undefined) return Promise.resolve(hit);
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;
  const request = fetcher()
    .then((value) => {
      const partial =
        typeof value === 'object' && value !== null && incomplete.has(value);
      // Not one that was forgotten in the meantime
      if (!partial && inFlight.get(key) === request) remember(key, value);
      return value;
    })
    .catch((error) => {
      doubt();
      throw error;
    })
    .finally(() => {
      if (inFlight.get(key) === request) inFlight.delete(key);
    });
  inFlight.set(key, request);
  return request;
}

/**
 * Loads through the cache. Cached data is available on the first render, so
 * going back to a screen shows it immediately at its old scroll position. The
 * sources' pages show what they had last time while the new one loads, and
 * keep it if that fails (`outdated`).
 * Pass a null key to wait.
 */
export function useLoad<T>(key: string | null, fetcher: () => Promise<T>) {
  const [state, setState] = useState<{
    key: string | null;
    data?: T;
    error?: boolean;
  }>({ key: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (key === null) return undefined;
    let active = true;
    load(key, fetcher).then(
      (data) => active && setState({ key, data }),
      (err) => {
        console.error(err);
        if (active) setState({ key, error: true });
      },
    );
    return () => {
      active = false;
    };
    // The key identifies the request; fetcher is a new closure every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const retry = useCallback(() => {
    setState({ key: null });
    setAttempt((n) => n + 1);
  }, []);

  // Asks again, although it is known. What is shown stays until then, or if it
  // can't be had.
  const latest = useRef(fetcher);
  latest.current = fetcher;
  const refresh = useCallback(async () => {
    if (key === null) return;
    try {
      const data = await latest.current();
      remember(key, data);
      setState((now) =>
        now.key === null || now.key === key ? { key, data } : now,
      );
    } catch (err) {
      console.error(err);
    }
  }, [key]);

  // What failed without a connection, or was only half there, loads once it is
  // back. What is shown stays until then.
  const isOnline = online.use();
  const wasOnline = useRef(isOnline);
  const { error: broken, data: shown } = state;
  useEffect(() => {
    const isBack = isOnline && !wasOnline.current;
    wasOnline.current = isOnline;
    const partial =
      typeof shown === 'object' && shown !== null && isIncomplete(shown);
    if (isBack && (broken || partial)) setAttempt((n) => n + 1);
  }, [isOnline, broken, shown]);

  const current = state.key === key ? state : undefined;
  const data = current?.data ?? (key === null ? undefined : recall<T>(key));
  const failed = current?.error ?? false;
  return {
    data,
    error: failed && data === undefined,
    outdated: failed && data !== undefined,
    retry,
    refresh,
  };
}
