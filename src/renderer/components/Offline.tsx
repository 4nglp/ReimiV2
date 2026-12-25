import { MouseEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Message } from './ui/States';
import { say } from './ui/Toast';
import {
  checkOnline,
  online,
  opensOffline,
  watchConnection,
} from '../lib/online';
import { animeSources, isAnimeSource } from '../sources/anime';
import { mangaSources } from '../sources/manga';

/** Mounted once: keeps the state right, and says when it changes */
export function useConnection() {
  const isOnline = online.use();
  const before = useRef(isOnline);
  useEffect(watchConnection, []);
  useEffect(() => {
    if (before.current === isOnline) return;
    before.current = isOnline;
    say(isOnline ? "You're back online" : "You're offline");
  }, [isOnline]);
  return isOnline;
}

/** Stops links that would only lead to a page that can't load */
export function stopAtOffline(e: MouseEvent) {
  if (online.get()) return;
  const link = (e.target as Element).closest?.('a[href]');
  const path = link?.getAttribute('href');
  if (!path || opensOffline(path)) return;
  e.preventDefault();
  e.stopPropagation();
  if (/^\/[^/]+\/read\//.test(path)) say("This chapter isn't downloaded");
  else if (/^\/es\//.test(path)) say('Episodes need a connection');
  else if (/^\/[^/]+\/\w+\//.test(path)) say("This title isn't downloaded");
  else say('This needs a connection');
}

/** In the sidebar, in place of the sites */
export function OfflineNote() {
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    const found = await checkOnline();
    setChecking(false);
    if (!found) say('Still no connection');
  };
  return (
    <section
      aria-label="Offline"
      className="fade-in mt-5 rounded-xl bg-surface p-3"
    >
      <h2 className="text-sm font-semibold">You&apos;re offline</h2>
      <p className="mt-1 text-[13px] leading-5 text-muted">
        Downloaded titles still open. The sites come back with your connection.
      </p>
      <button
        type="button"
        disabled={checking}
        onClick={check}
        className="mt-3 h-8 w-full rounded-lg bg-ink/10 text-[13px] font-medium transition-colors duration-150 hover:bg-ink/20 disabled:text-muted"
      >
        {checking ? 'Checking' : 'Check again'}
      </button>
    </section>
  );
}

const SITE_PAGE = /^\/([^/]+)(?:\/search)?\/?$/;

const nameOf = (source: string) =>
  isAnimeSource(source) ? animeSources[source] : mangaSources[source]?.name;

/** The sites' own pages and the profile have nothing to show without one. */
export function NeedsConnection({ children }: { children: ReactNode }) {
  const isOnline = online.use();
  const { pathname } = useLocation();
  const page = pathname.match(SITE_PAGE)?.[1];
  if (isOnline || !page || opensOffline(pathname)) return children;
  return (
    <div className="px-8">
      <Message
        title="You're offline"
        action={
          <>
            <Link to="/downloads" className="btn btn-primary">
              Go to downloads
            </Link>
            <Link to="/" className="btn btn-quiet">
              Library
            </Link>
          </>
        }
      >
        {nameOf(page) ?? 'Your profile'} needs a connection, and opens here as
        soon as there is one.
      </Message>
    </div>
  );
}
