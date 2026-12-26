import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { safeDecode } from './text';
import { isAnimeSource } from '../sources/anime';
import { mangaSources } from '../sources/manga';

/**
 * Links to a title that work outside of the app. Discord takes only web
 * addresses, so they lead to a page of the website, which opens the app at
 * `reimi://open/<path>`. What follows the `#` never reaches a server.
 */
const PAGE = 'https://4nglp.github.io/ReimiV2/open.html';
/** Discord takes no longer ones. */
const MAX_URL = 512;

const ANIME_PAGES = ['seasons', 'movies', 'animes'];

/**
 * The path of a title's page, or nothing if it is anything else: these come
 * from other people.
 */
export function entryAt(path: string) {
  const [start, source, kind, slug, ...rest] = path.split('/');
  if (start || !slug || rest.length) return undefined;
  const isOne = isAnimeSource(source)
    ? ANIME_PAGES.includes(kind)
    : Object.hasOwn(mangaSources, source) && kind === 'manga';
  const name = safeDecode(slug);
  if (!isOne || /[/\\?#%]|^\.+$/.test(name)) return undefined;
  return `/${source}/${kind}/${encodeURIComponent(name)}`;
}

export function linkTo(path: string) {
  const entry = entryAt(path);
  const link = entry && `${PAGE}#${entry}`;
  return link && link.length <= MAX_URL ? link : undefined;
}

/** What the app was opened with */
export function entryOf(link: unknown) {
  const [, path] = String(link).match(/^reimi:\/\/open(\/[^?#]*)$/i) ?? [];
  return path && entryAt(path.replace(/\/$/, ''));
}

/** Mounted once: opens the title of a link that was clicked elsewhere */
export function useEntryLinks() {
  const navigate = useNavigate();
  useEffect(() => {
    const { ipcRenderer } = window.electron;
    const open = async () => {
      const entry = entryOf(await ipcRenderer.invoke('take-link'));
      if (!entry) return;
      if (document.fullscreenElement) await document.exitFullscreen();
      navigate(entry);
    };
    const quietly = () => {
      open().catch(console.error);
    };
    // One may have been waiting since before the page was there.
    quietly();
    return ipcRenderer.on('link', quietly);
  }, [navigate]);
}
