import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { isIn } from './categories';
import { version } from './changes';
import { linkTo } from './entryLink';
import createSignal from './signal';
import { SeriesItem, library, prefs } from './store';
import { countSeries, safeDecode } from './text';
import { animeSources, isAnimeSource } from '../sources/anime';
import { isNovel, mangaSources } from '../sources/manga';

/** What the Discord profile says, screen by screen */
export type Presence = {
  kind: 'watching' | 'reading' | 'browsing';
  title: string;
  /** Under it, e.g. "Episode 7" */
  label?: string;
  /** Without one it is the logo */
  coverURL?: string;
  /** The page of the title, which others can open with a button */
  path?: string;
  /** While a video plays, in seconds */
  clock?: { time: number; duration: number; speed: number };
};

/** Seeking and buffering move the clock; playing on doesn't. */
const DRIFT = 2000;
const MAX_TEXT = 128;
const MAX_URL = 256;
/** `main/discord.ts` puts the application's own icon here. */
const LOGO = 'logo';
/** Shown when the logo is pointed at */
const APP = ['Reimi', version].filter(Boolean).join(' ');
const OPENED = Date.now();

/** Discord refuses texts of one letter and long ones. */
const fit = (text: string) =>
  text.length > MAX_TEXT
    ? `${text.slice(0, MAX_TEXT - 1)}…`
    : text.padEnd(2, '\u200b');

/** From the screen that is open, where the address alone doesn't say enough */
export const reported = createSignal<Presence | null>(null);

/** The small player's comes before that of the page around it. */
const said: Record<'corner' | 'screen', Presence | null> = {
  corner: null,
  screen: null,
};
const report = (who: keyof typeof said, presence: Presence | null) => {
  said[who] = presence;
  reported.set(said.corner ?? said.screen);
};

/** Shows this for as long as the screen is open */
export default function useDiscord(
  presence: Presence | null,
  inCorner = false,
) {
  const who = inCorner ? 'corner' : 'screen';
  const { clock, ...rest } = presence ?? {};
  // The clock runs on by itself; `useDiscordStatus` is told when it jumps.
  const started = useRef(0);
  if (clock) {
    const start = Date.now() - (clock.time / clock.speed) * 1000;
    if (Math.abs(start - started.current) > DRIFT) {
      started.current = Math.round(start);
    }
  }
  const key = JSON.stringify([
    rest,
    clock && [started.current, clock.duration, clock.speed],
  ]);
  useEffect(() => {
    report(who, presence);
    // The key says when it is something else.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, who]);
  useEffect(() => () => report(who, null), [who]);
}

const browsing = (title: string, label?: string): Presence => ({
  kind: 'browsing',
  title,
  label,
});

/** For the screens that don't report anything themselves */
export function screenAt(
  pathname: string,
  search: string,
  series: SeriesItem[],
): Presence | null {
  const [, first = '', second = '', ...rest] = safeDecode(pathname).split('/');
  const query = new URLSearchParams(search).get('q')?.trim();
  const wanted = query ? `“${query}”` : undefined;

  // They report themselves; what was shown stays while they load.
  if (first === 'es' || second === 'read') return null;
  if (!first) {
    return query
      ? browsing('Searching the library', wanted)
      : browsing('In the library', countSeries(series.length));
  }
  if (first === 'category') {
    const name = [second, ...rest].join('/');
    const count = series.filter((item) => isIn(item, name)).length;
    return query
      ? browsing(`Searching ${name}`, wanted)
      : browsing(name, `Category, ${countSeries(count)}`);
  }
  if (first === 'favorites') return browsing('In the favorites', wanted);
  if (first === 'downloads') return browsing('In the downloads');
  if (first === 'profile') return browsing('On the profile');
  // Someone's profile says whose it is once it is there.
  if (first === 'people') return browsing('Finding people');
  if (first === 'together') return browsing('Joining a friend');
  if (first === 'chat') {
    // One with a friend says who it is once it is there.
    return second
      ? browsing('In the chat')
      : browsing('In the global chat', 'Talking with everyone');
  }
  if (first === 'search') return browsing('Searching everywhere', wanted);
  if (first === 'year') return browsing('Looking back at 2026');
  if (first === 'calendar') return browsing('In the calendar');
  if (first === 'settings') return browsing('In the settings');
  const anime = isAnimeSource(first);
  const source = anime ? animeSources[first] : mangaSources[first]?.name;
  if (!source) return browsing('Browsing');
  let label = isNovel(first) ? 'Novels' : 'Manga';
  if (anime) label = 'Anime';
  return second === 'search'
    ? browsing(`Searching ${source}`, wanted)
    : browsing(`Browsing ${source}`, label);
}

/** Those one watches or reads with */
export type Company = {
  id: string;
  kind: Presence['kind'];
  names: string[];
  /** How many could be there at most */
  most: number;
};
/** `useTogether` says so */
export const company = createSignal<Company | null>(null);

/** "with Odlan, Zine and 2 more" */
function withWhom(names: string[]) {
  const shown = names.slice(0, names.length > 3 ? 2 : 3);
  const more = names.length - shown.length;
  const all = more ? [...shown, `${more} more`] : shown;
  return all.length > 1
    ? `with ${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`
    : `with ${all[0]}`;
}

export function toActivity(
  { kind, title, label, coverURL = '', path = '', clock }: Presence,
  since: number,
  others?: Company | null,
) {
  const state = [label, others && withWhom(others.names)]
    .filter(Boolean)
    .join(', ');
  // What follows a `#` is for this app only.
  const image = coverURL.split('#')[0];
  const hasCover = image.startsWith('https://') && image.length <= MAX_URL;
  const link = linkTo(path);
  let timestamps: { start: number; end?: number } | undefined;
  if (kind !== 'watching') timestamps = { start: since };
  else if (clock) {
    const start = Math.round(Date.now() - (clock.time / clock.speed) * 1000);
    timestamps = {
      start,
      end: start + Math.round((clock.duration / clock.speed) * 1000),
    };
  }
  return {
    // "Watching"; there is none for reading, so the others are "Playing"
    type: kind === 'watching' ? 3 : 0,
    // The list of members shows the title of a series, or else the app's name.
    status_display_type: kind === 'browsing' ? 0 : 2,
    details: fit(title),
    state: state ? fit(state) : undefined,
    // "2 of 6", beside it
    party: others
      ? {
          id: `reimi-${others.id}`,
          size: [others.names.length + 1, others.most],
        }
      : undefined,
    buttons: link && [{ label: 'Open in Reimi', url: link }],
    timestamps,
    assets: hasCover
      ? {
          large_image: image,
          large_text: fit(title),
          small_image: LOGO,
          small_text: APP,
        }
      : { large_image: LOGO, large_text: APP },
  };
}

/** Mounted once: tells the main process, which passes it on to Discord */
export function useDiscordStatus() {
  const { discord } = prefs.use();
  const { pathname, search } = useLocation();
  const series = library.use();
  const own = reported.use();
  const presence = own ?? screenAt(pathname, search, series);
  const there = company.use();
  const others = there?.kind === presence?.kind ? there : null;
  const reading = useRef({ title: '', since: 0 });
  const key = JSON.stringify(own ? null : presence);

  useEffect(() => {
    const send = (activity: object | null) =>
      window.electron.ipcRenderer.sendMessage('discord', activity);
    if (!discord) {
      send(null);
      return;
    }
    if (!presence?.title) return;
    let since = OPENED;
    if (presence.kind === 'reading') {
      // One chapter after another is one sitting.
      if (reading.current.title !== presence.title) {
        reading.current = { title: presence.title, since: Date.now() };
      }
      since = reading.current.since;
    } else if (!/\/read\//.test(pathname)) {
      reading.current.title = '';
    }
    send(toActivity(presence, since, others));
    // `own` is a new object each time it changes, the other one every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discord, own, key, others]);
}
