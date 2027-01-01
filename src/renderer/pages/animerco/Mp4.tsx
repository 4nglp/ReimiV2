import {
  MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getMovie } from '../../ext/animerco';
import { Copy, EpisodeControls } from '../../ext/animerco/types';
import ChapterCard from '../../components/reader/ChapterCard';
import EpisodeDrawer from '../../components/player/EpisodeDrawer';
import MiniControls from '../../components/player/MiniControls';
import NextUp from '../../components/player/NextUp';
import WhatNext from '../../components/player/WhatNext';
import SettingsPanel from '../../components/player/SettingsPanel';
import Subtitles from '../../components/player/Subtitles';
import Timeline from '../../components/player/Timeline';
import Video from '../../components/player/Video';
import useCorner from '../../components/player/useCorner';
import {
  BarButton,
  BarHeading,
  Note,
  SettingsButton,
  releaseFocus,
} from '../../components/ui/Bar';
import Together, { TogetherButton } from '../../components/together/Together';
import Cover from '../../components/ui/Cover';
import { Corner, cornerOf } from '../../components/ui/Panel';
import { Message } from '../../components/ui/States';
import {
  Back5Icon,
  ExitFullscreenIcon,
  Forward5Icon,
  FullscreenIcon,
  MutedIcon,
  PauseIcon,
  PlayIcon,
  VolumeIcon,
} from '../../components/ui/icons';
import useDiscord from '../../lib/discord';
import { useGoToSeries } from '../../lib/history';
import { ActionId, actionAt, useKeyNames } from '../../lib/keys';
import { touring } from '../../lib/guide';
import useIdleCursor from '../../lib/idleCursor';
import { useLoad } from '../../lib/load';
import { watchedIn } from '../../lib/marks';
import { Playing, mini } from '../../lib/mini';
import { seasonPage, usePosters } from '../../lib/posters';
import { getSkips } from '../../lib/skipTimes';
import {
  Entry,
  change,
  decides,
  isForPanel,
  openingOf,
  panelOpen,
  party,
  placeNow,
  useWatchTogether,
  wishedPlace,
} from '../../lib/together';
import { useStill } from '../../lib/stills';
import { prefs, watching } from '../../lib/store';
import { Track, languageOf, pickTrack } from '../../lib/subtitles';
import {
  episodeLabel,
  episodeNumber,
  safeDecode,
  seasonTitle,
} from '../../lib/text';
import {
  episodeOf,
  playTime,
  resumeTime,
  saveWatching,
  watchPath,
} from '../../lib/watching';
import {
  getControls,
  getCopies,
  getSeasonOf,
  getVideo,
  keyOf,
  pageOf,
  siteOf,
  sourceOf,
  renews,
} from '../../sources/anime';
import { Opening } from '../../types';

/** How often the position is saved while playing, in milliseconds */
const SAVE_EVERY = 5000;
/** The controls leave after the pointer hasn't moved for this long */
/** Go on for as long as their key is held */
const HELD: ActionId<'player'>[] = ['back', 'forward', 'louder', 'quieter'];
const IDLE_AFTER = 2500;
/** After this long, other servers are offered on the loading screen */
const SLOW_AFTER = 8000;
/** How long to wait for new copies when all were removed, and between looks */
const RENEWED_WITHIN = 120000;
const LOOK_EVERY = 8000;
/** Seconds left when the next episode is offered, if the credits are unknown */
const NEARLY_OVER = 30;
/* Most intros are a minute and a half, and in the first minutes. */
const INTRO = 85;
const INTRO_BY = 6 * 60;
/** Shorter ones seldom have any */
const FULL_EPISODE = 15 * 60;

type About = {
  key: string;
  title: string;
  /** From the episode itself, where there is one */
  posterURL: string;
  /** A movie's own cover; an episode's comes with its season */
  coverURL?: string;
  next?: string;
};

/** The player. `PlayerHost` keeps it mounted when it becomes `small`. */
export default function Mp4({
  t,
  movie,
  opening,
  small,
}: Playing & { small: boolean }) {
  const { pathname } = useLocation();
  const kind = movie ? 'movies' : 'episodes';
  const navigate = useNavigate();
  const goToSeries = useGoToSeries();
  const { volume, speed: ownSpeed, ...chosen } = prefs.use();
  const progress = watching.use();
  const posterOf = usePosters();

  const [url, setUrl] = useState('');
  const [copies, setCopies] = useState<Copy[]>([]);
  const [server, setServer] = useState('');
  /** What the stream can be heard in */
  const [audios, setAudios] = useState<Track[]>([]);
  const [failed, setFailed] = useState(false);
  /** The first picture is there; until then the loading screen covers it */
  const [ready, setReady] = useState(false);
  const [about, setAbout] = useState<About | null>(null);
  const [ep, setEp] = useState<EpisodeControls | null>(null);

  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);

  const [edge, setEdge] = useState<'top' | 'bottom' | null>(null);
  const [idle, setIdle] = useState(false);
  const [slow, setSlow] = useState(false);
  /** Its copies were removed, and new ones are on their way */
  const [renewing, setRenewing] = useState(false);
  const [settings, setSettings] = useState<Corner | null>(null);
  const [listing, setListing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [note, setNote] = useState<{ text: string; detail?: string } | null>(
    null,
  );
  const [fullscreen, setFullscreen] = useState(false);

  const container = useRef<HTMLDivElement>(null);
  const corner = useCorner(container, small);
  const vid = useRef<HTMLVideoElement>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout>>();
  const idleTimer = useRef<ReturnType<typeof setTimeout>>();
  /** Jumps in a row add up: +5, +10, +15 */
  const jumped = useRef({ total: 0, at: 0 });

  /** Copies already tried, so a broken one isn't picked again by itself */
  const tried = useRef(new Set<string>());
  /** When to stop waiting for new copies; 0 before it was needed */
  const renewUntil = useRef(0);
  /** Where to continue after changing to another copy */
  const resumeAt = useRef(0);
  /** Goes up with every request, so a late answer to an old one is ignored */
  const request = useRef(0);
  /** Where the intro and credits begin that were skipped already */
  const passed = useRef(new Set<number>());
  /** What is playing, for the Continue watching list */
  const playingNow = useRef<About | null>(null);
  const position = useRef({ time: 0, duration: 0, savedAt: 0 });
  const coverNow = useRef('');
  const embedded = copies.some((copy) => copy.embed && copy.label === server);
  const together = useWatchTogether({
    t,
    video: vid,
    embedded,
    onEntry: (entry: Entry) => {
      const state = openingOf(entry);
      if (small)
        mini.set({ t: entry.path, movie: entry.movie, opening: state });
      else {
        navigate(watchPath(entry.movie ? 'movies/' : '', entry.path), {
          replace: true,
          state,
        });
      }
    },
  });
  const speed = together.now?.speed ?? ownSpeed;
  const latest = useRef(t);
  latest.current = t;

  const series = ep?.backToDetails ? safeDecode(ep.backToDetails) : '';
  const { data: season } = useLoad(
    series && !movie ? `season of:${series}/${t}` : null,
    () => getSeasonOf(series, t),
  );
  const index =
    season?.eps.findIndex(({ path }) => safeDecode(path) === t) ?? -1;
  const numberOf = (title = '') => episodeNumber(title);
  const number = numberOf(season?.eps[index]?.title);
  const { data: skips = [] } = useLoad(
    season?.malId && number && duration
      ? `skips:${season.malId}/${number}/${Math.round(duration)}`
      : null,
    () => getSkips(season!.malId!, number, duration),
  );

  const site = siteOf(t, kind);
  const next = safeDecode(ep?.nextEp ?? '');
  const previous = safeDecode(ep?.previousEp ?? '');
  const nextEp = season?.eps.find(({ path }) => safeDecode(path) === next);
  const name = season?.names?.[number] ?? opening?.name;
  // What it was opened with comes first, so it doesn't change while loading.
  const ownCover =
    opening?.coverURL || season?.posterURL || about?.coverURL || '';
  const animerco = sourceOf(t) === 'animerco';
  // Elsewhere only its page says so.
  const film =
    movie ||
    series.startsWith('movies/') ||
    !!opening?.series?.includes('/movies/');
  const cover = posterOf(
    ownCover,
    ...[
      opening?.series,
      animerco && (movie ? `/animerco/movies/${t}` : seasonPage(t)),
      about && pageOf(about.key),
    ].filter((path): path is string => !!path),
  );
  const shownTitle = opening?.title || about?.title;
  const still = useStill(
    t,
    opening?.pictureURL || (about && !movie ? about.posterURL : ''),
  );
  const picture =
    still.src || opening?.pictureURL || about?.posterURL || opening?.coverURL;
  coverNow.current = ownCover;
  const label = film
    ? 'Movie'
    : [episodeOf(t), name].filter(Boolean).join(' - ');

  const skip = skips.find(
    ({ start, end }) => time >= start && time < end - 1.5,
  );
  const credits = skip?.kind === 'credits';
  const offerNext =
    !!next &&
    !dismissed &&
    duration > 0 &&
    (ended || credits || duration - time <= NEARLY_OVER);
  // Nothing follows here, so there may be another season, or the manga.
  const offerMore =
    !!season?.id &&
    !!ep &&
    !next &&
    index === season.eps.length - 1 &&
    !dismissed &&
    duration > 0 &&
    (ended || credits || duration - time <= NEARLY_OVER);

  const save = () => {
    if (!t || !playingNow.current) return;
    const { key, ...rest } = playingNow.current;
    const { time: at, duration: length } = position.current;
    position.current.savedAt = Date.now();
    saveWatching(key, {
      ...rest,
      coverURL: coverNow.current || undefined,
      path: t,
      time: at,
      duration: length,
      ...(season && watchedIn(season)),
    });
  };

  const flash = (text: string, detail = '', ms = 800) => {
    setNote({ text, detail });
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), ms);
  };

  // Episodes replace each other in history, so leaving always goes back to
  // the screen the player was opened from.
  const open = (path: string) => {
    setListing(false);
    const opened = season?.eps.find((entry) => safeDecode(entry.path) === path);
    if (together.now) {
      // For everyone, and then here as for them
      const named = season?.names?.[numberOf(opened?.title)];
      change({
        entry: {
          ...together.now.entry,
          path,
          label: [episodeOf(path), named].filter(Boolean).join(' - '),
        },
      });
      return;
    }
    setSettings(null);
    const state: Opening = {
      title: shownTitle ?? '',
      coverURL: ownCover,
      series: opening?.series,
      pictureURL: opened?.coverURL,
      name: season?.names?.[numberOf(opened?.title)],
    };
    if (small) mini.set({ t: path, movie: false, opening: state });
    else navigate(watchPath('', path), { replace: true, state });
  };

  /* Fullscreen, the same way the reader does it */

  const staying = useRef(false);
  const left = useRef(false);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    navigate(-1);
  }, [navigate]);

  useEffect(() => {
    if (small) return undefined;
    // It may be back from the corner.
    left.current = false;
    staying.current = false;
    const onChange = () => {
      const active = !!document.fullscreenElement;
      setFullscreen(active);
      if (!active && !staying.current) leave();
      staying.current = false;
    };
    document.addEventListener('fullscreenchange', onChange);
    if (prefs.get().playerFullscreen && !document.fullscreenElement) {
      // Refused when it wasn't opened by a click; it works windowed.
      container.current?.requestFullscreen().catch(() => {});
    }
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      setFullscreen(false);
    };
  }, [leave, small]);

  const toggleFullscreen = () => {
    const wanted = !document.fullscreenElement;
    prefs.update((all) => ({ ...all, playerFullscreen: wanted }));
    if (wanted) container.current?.requestFullscreen().catch(() => {});
    else {
      staying.current = true;
      document.exitFullscreen();
    }
  };

  /* The corner. Where it was opened from is what one sees around it. */

  const toCorner = (glides = true) => {
    if (failed || left.current) return;
    left.current = true;
    staying.current = true;
    if (!glides) corner.stayStill();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setSettings(null);
    setListing(false);
    setNote(null);
    mini.set({
      t,
      movie,
      opening: {
        ...opening,
        title: shownTitle ?? '',
        coverURL: ownCover,
        series: opening?.series ?? (about ? pageOf(about.key) : undefined),
      },
    });
    navigate(-1);
  };
  const fromCorner = () =>
    navigate(watchPath(movie ? 'movies/' : '', t), { state: opening });

  /* Finding a copy that plays */

  const drop = (name: string) =>
    setCopies((list) => list.filter((entry) => entry.label !== name));

  /** Looks again later for copies that replace the removed ones */
  const waitForNew = async (id: number) => {
    if (!renewUntil.current) {
      const coming = await renews(t).catch(() => false);
      if (id !== request.current) return;
      renewUntil.current = Date.now() + (coming ? RENEWED_WITHIN : 0);
    }
    const more = Date.now() < renewUntil.current;
    setRenewing(more);
    setFailed(!more);
    if (!more) return;
    setUrl('');
    setReady(false);
    setTimeout(async () => {
      if (id !== request.current) return;
      tried.current.clear();
      const list = await getCopies(t, kind).catch((): Copy[] => []);
      if (id !== request.current) return;
      setCopies(list);
      // eslint-disable-next-line no-use-before-define
      await playFirst(list);
    }, LOOK_EVERY);
  };

  /** Plays the best copy that still works */
  const playFirst = async (list: Copy[]) => {
    request.current += 1;
    const id = request.current;
    const untried = list.filter((copy) => !tried.current.has(copy.label));
    for (const copy of untried) {
      tried.current.add(copy.label);
      setServer(copy.label);
      try {
        const address = await getVideo(copy);
        if (id !== request.current) return;
        setRenewing(false);
        setUrl(address);
        return;
      } catch (error) {
        console.error(error);
        if (id !== request.current) return;
        drop(copy.label);
      }
    }
    await waitForNew(id);
  };

  const load = async () => {
    request.current += 1;
    const id = request.current;
    tried.current.clear();
    // Where the others are, if there are any
    const at = party.get();
    resumeAt.current =
      at?.kind === 'watching' && at.entry.path === t
        ? placeNow(at)
        : resumeTime(t);
    try {
      const list = await getCopies(t, kind);
      if (id !== request.current) return;
      setCopies(list);
      await playFirst(list);
    } catch (error) {
      console.error(error);
      if (id === request.current) await waitForNew(id);
    }
  };

  const pick = async (name: string) => {
    if (name === server) return;
    request.current += 1;
    const id = request.current;
    flash(name, 'Changing server', 1500);
    try {
      // The addresses may have expired since the episode was opened
      const copy = (await getCopies(t, kind)).find(
        (entry) => entry.label === name,
      );
      if (!copy) throw new Error('Copy is gone');
      const address = await getVideo(copy);
      if (id !== request.current) return;
      tried.current.add(name);
      resumeAt.current = vid.current?.currentTime ?? resumeAt.current;
      setUrl(address);
      setServer(name);
    } catch (error) {
      console.error(error);
      if (id !== request.current) return;
      drop(name);
      flash(name, 'was removed', 2500);
    }
  };

  const describe = async () => {
    try {
      let found: About | null = null;
      if (movie) {
        const { title, posterURL, bannerURL } = await getMovie(t);
        found = {
          key: `movies/${t}`,
          title,
          posterURL: bannerURL || posterURL,
          coverURL: posterURL,
        };
      } else {
        const controls = await getControls(t);
        if (latest.current !== t) return;
        setEp(controls);
        found = {
          key: keyOf(t, safeDecode(controls.backToDetails)),
          title: seasonTitle(controls.epTitle.replace(/\s*الحلقة.*$/, '')),
          posterURL: controls.posterURL,
          next: safeDecode(controls.nextEp) || undefined,
        };
      }
      if (latest.current !== t) return;
      setAbout(found);
      // Without its series there is nothing to list it under.
      if (!found.key.endsWith('/')) playingNow.current = found;
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    setUrl('');
    setServer('');
    setCopies([]);
    setFailed(false);
    setRenewing(false);
    renewUntil.current = 0;
    setReady(false);
    setEp(null);
    setTime(0);
    setDuration(0);
    setBuffered(0);
    setEnded(false);
    setWaiting(false);
    setDismissed(false);
    passed.current.clear();
    load();
    describe();
    return () => {
      request.current += 1;
      if (position.current.time > 0) save();
      playingNow.current = null;
      position.current = { time: 0, duration: 0, savedAt: 0 };
    };
  }, [t]);

  useEffect(() => {
    setSlow(false);
    if (ready || !server) return undefined;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER);
    return () => clearTimeout(timer);
  }, [ready, server, t]);

  /* Controls */

  const togglePlay = () => {
    const el = vid.current;
    if (!el) return;
    if (together.now) together.toggle();
    else if (el.paused) el.play().catch(() => {});
    else el.pause();
  };

  // Nobody misses anything while the guide is over it.
  const isShown = !!touring.use();
  useEffect(() => {
    const el = vid.current;
    if (!isShown || !el || el.paused || party.get()) return undefined;
    el.pause();
    return () => {
      el.play().catch(() => {});
    };
  }, [isShown]);

  /** Whether it is there now */
  const seek = (to: number) => {
    if (!vid.current) return false;
    if (!decides()) {
      // Only once the others said yes, if at all
      change({ place: to });
      return false;
    }
    // Whoever goes into an intro wants to see it.
    skips
      .filter(({ start, end }) => to >= start && to < end)
      .forEach(({ start }) => passed.current.add(start));
    vid.current.currentTime = to;
    // Kept even if one leaves before the video is there.
    position.current.time = to;
    setTime(to);
    setEnded(false);
    if (together.now) change({ place: to });
    return true;
  };

  const jump = (seconds: number) => {
    if (!vid.current || !duration) return;
    // Pressed again while the others are asked, it is further from there.
    const from = wishedPlace() ?? vid.current.currentTime;
    const to = Math.max(0, Math.min(duration - 0.5, from + seconds));
    if (!seek(to)) return;
    const { total, at } = jumped.current;
    const going = Date.now() - at < 800 && Math.sign(total) === seconds / 5;
    jumped.current = {
      total: going ? total + seconds : seconds,
      at: Date.now(),
    };
    flash(
      `${seconds > 0 ? '+' : '−'}${Math.abs(jumped.current.total)} s`,
      `${playTime(to)} / ${playTime(duration)}`,
    );
  };

  const changeVolume = (to: number, quiet = false) => {
    const value = Math.round(Math.max(0, Math.min(1, to)) * 100) / 100;
    prefs.update((all) => ({ ...all, volume: value }));
    setMuted(false);
    if (!quiet) flash(`${Math.round(value * 100)}%`, 'Volume');
  };

  const toggleMute = () => {
    setMuted(!muted);
    flash(
      muted ? `${Math.round(volume * 100)}%` : 'Muted',
      muted ? 'Volume' : '',
    );
  };

  const setSpeed = (value: number) => {
    if (together.now) change({ speed: value });
    else prefs.update((all) => ({ ...all, speed: value }));
  };

  useEffect(() => {
    if (!vid.current) return;
    vid.current.volume = volume;
    vid.current.muted = muted;
    vid.current.playbackRate = speed;
  }, [volume, muted, speed, url]);

  /* What is heard and read, where the stream has several */

  useEffect(() => setAudios([]), [url]);

  const written = copies.find((copy) => copy.label === server)?.subtitles ?? [];
  const readable = pickTrack(written, chosen.subtitles, 'en');
  const subtitle = chosen.subtitlesOn ? readable : undefined;
  const audio = pickTrack(audios, chosen.audio, 'ja');

  const pickSubtitles = (track?: Track) =>
    prefs.update((all) => ({
      ...all,
      subtitlesOn: !!track,
      ...(track && {
        subtitles: { language: track.language, name: track.name },
      }),
    }));
  const pickAudio = (track?: Track) =>
    track &&
    prefs.update((all) => ({
      ...all,
      audio: { language: track.language, name: track.name },
    }));

  const toggleSubtitles = () => {
    if (!readable) {
      flash('No subtitles', 'to turn on or off', 1500);
      return;
    }
    prefs.update((all) => ({ ...all, subtitlesOn: !subtitle }));
    flash(subtitle ? 'Off' : languageOf(readable.language), 'Subtitles');
  };

  /** Nobody marked where its intro is, so it can only be passed by hand. */
  const canPass =
    !film && !skips.length && duration > FULL_EPISODE && time < INTRO_BY;
  const pass = () => {
    if (!seek(time + INTRO)) return;
    flash('+1:25', `${playTime(time + INTRO)} / ${playTime(duration)}`);
  };
  const skipAhead = () => {
    if (offerNext) open(next);
    else if (skip) seek(skip.end);
    else if (canPass) pass();
  };

  // Once each: going back to it shows it. With others one decides by hand.
  const passing =
    !together.now &&
    ready &&
    playing &&
    !!skip &&
    ((skip.kind === 'intro' && chosen.skipIntro) ||
      (credits && chosen.skipCredits)) &&
    !passed.current.has(skip.start);
  useEffect(() => {
    if (!passing || !skip) return;
    passed.current.add(skip.start);
    // At the very end the next episode is offered, as always.
    seek(Math.min(skip.end, duration - 0.3));
    flash(credits ? 'Credits' : 'Intro', 'Skipped', 1500);
  }, [passing]);

  const pausedNow = ready && !playing && !ended && !embedded;
  useDiscord(
    // Paused in the corner, it is the page that one is at.
    shownTitle && !failed && !(small && pausedNow)
      ? {
          kind: 'watching',
          title: shownTitle,
          label: pausedNow ? `${label} (paused)` : label,
          coverURL: cover,
          path: opening?.series ?? (about ? pageOf(about.key) : undefined),
          clock:
            playing && duration > 0 ? { time, duration, speed } : undefined,
        }
      : null,
    small,
  );

  // Its player doesn't say how far it is, only that it was opened.
  useEffect(() => {
    if (!embedded || !url) return undefined;
    const timer = setTimeout(save, SAVE_EVERY);
    return () => clearTimeout(timer);
  }, [embedded, url]);

  const keyFor = useKeyNames('player');
  const actions: Partial<Record<ActionId<'player'>, () => void>> = {
    nextEpisode: () => next && open(next),
    previousEpisode: () => previous && open(previous),
    series: () =>
      ep?.backToDetails && goToSeries(pageOf(keyOf(t, ep.backToDetails))),
    list: () => season && setListing(!listing),
    fullscreen: toggleFullscreen,
    mini: () => !embedded && toCorner(false),
    skip: () => skipAhead(),
    ...(vid.current && {
      play: togglePlay,
      forward: () => jump(5),
      back: () => jump(-5),
      louder: () => changeVolume(volume + 0.1),
      quieter: () => changeVolume(volume - 0.1),
      mute: toggleMute,
      subtitles: toggleSubtitles,
    }),
  };
  const handlers = useRef({
    key: (() => {}) as (e: KeyboardEvent) => void,
    wheel: (() => {}) as (e: WheelEvent) => void,
  });
  handlers.current = {
    key: (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isForPanel(e)) return;
      if (small) {
        // The page has all the others.
        const isTaken =
          !!document.querySelector('dialog[open]') ||
          !!(e.target as Element).closest?.(
            'input, textarea, select, [contenteditable]',
          );
        if (!isTaken && actionAt('player', e) === 'mini') fromCorner();
        return;
      }
      if (e.key === 'Escape') {
        // Or the page it goes back to would take the same press and go back too.
        e.preventDefault();
        if (settings) setSettings(null);
        else if (listing) setListing(false);
        else if (panelOpen.get()) panelOpen.set(false);
        else leave();
        return;
      }
      // On a focused button, Enter presses it.
      if (e.code === 'Enter' && (e.target as Element).closest?.('button, a'))
        return;
      const pressed = actionAt('player', e);
      // 1 to 9 go to that tenth, unless they were given to something else.
      const tenth = Number(e.code.match(/^(?:Digit|Numpad)([1-9])$/)?.[1]);
      if (!pressed && tenth && vid.current && duration && !embedded) {
        e.preventDefault();
        const to = (duration * tenth) / 10;
        if (seek(to))
          flash(`${tenth}0%`, `${playTime(to)} / ${playTime(duration)}`);
        return;
      }
      const action = pressed && actions[pressed];
      if (!action) return;
      e.preventDefault();
      if (!e.repeat || HELD.includes(pressed)) action();
    },
    wheel: (e) => {
      if (!vid.current || small) return;
      e.preventDefault();
      changeVolume(volume - Math.sign(e.deltaY) * 0.05);
    },
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handlers.current.key(e);
    const onWheel = (e: WheelEvent) => handlers.current.wheel(e);
    document.addEventListener('keydown', onKey);
    document.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('wheel', onWheel);
      clearTimeout(noteTimer.current);
      clearTimeout(idleTimer.current);
    };
  }, []);

  /** Only the part near the pointer shows, so moving it hides no picture */
  const onMouseMove = (e: ReactMouseEvent) => {
    const at = e.clientY / window.innerHeight;
    if (at < 0.15) setEdge('top');
    else setEdge(at > 0.8 ? 'bottom' : null);
    setIdle(false);
    clearTimeout(idleTimer.current);
    if ((e.target as Element).closest('[data-bar]')) return;
    idleTimer.current = setTimeout(() => setIdle(true), IDLE_AFTER);
  };

  const closeSettings = useCallback(() => setSettings(null), []);
  const openSettings = () =>
    setSettings(settings ? null : cornerOf(container, embedded));

  const paused = ready && !playing;
  const chatting = panelOpen.use();
  const busy = !!settings || listing;
  const cursor = useIdleCursor(busy || failed || chatting);
  // The guide points at them.
  const held = paused || busy || isShown;
  const showTop = held || (edge === 'top' && !idle);
  const showBottom = held || (edge === 'bottom' && !idle);
  const hidden = 'pointer-events-none opacity-0 focus-within:opacity-100';
  // The loading screen has the title in the middle already.
  const named = ready || embedded;
  const heading = (
    <BarHeading
      title={(named && about?.title) || ''}
      label={named ? label : ''}
      onBack={leave}
    />
  );
  const settingsButton = (
    <SettingsButton open={!!settings} onClick={openSettings} />
  );
  const listButton = season && season.eps.length > 1 && (
    <BarButton
      tour="bar-episodes"
      label="Episodes"
      keys={keyFor('list')}
      onClick={() => setListing(true)}
    >
      Episodes
    </BarButton>
  );

  const renderPlayer = () => {
    if (small && (failed || (embedded && url))) {
      return failed ? (
        <p className="flex h-full items-center px-6 text-sm leading-6 text-muted">
          This {film ? 'movie' : 'episode'} can&apos;t be played here.
        </p>
      ) : (
        <iframe
          key={url}
          src={url}
          title="Mega player"
          allow="autoplay"
          className="h-full w-full"
        />
      );
    }
    if (failed) {
      return (
        <div className="mx-auto flex h-full max-w-3xl flex-col justify-center px-8">
          <Message
            title={`This ${film ? 'movie' : 'episode'} can't be played here`}
            action={
              <div className="flex gap-3">
                <a
                  href={site.url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary"
                >
                  Watch on {site.name}
                </a>
                {next && (
                  <button
                    type="button"
                    className="btn btn-quiet"
                    onClick={() => open(next)}
                  >
                    Next episode
                  </button>
                )}
                <button type="button" className="btn btn-quiet" onClick={leave}>
                  Go back
                </button>
              </div>
            }
          >
            Its videos were removed from the servers Reimi can play. {site.name}{' '}
            may still have it on another one, which opens in your browser.
          </Message>
        </div>
      );
    }

    if (embedded && url) {
      return (
        <div className="flex h-full w-full flex-col">
          {/* Above the player, which keeps the mouse and keys to itself */}
          <div className="flex h-16 shrink-0 items-center gap-1 px-4">
            {heading}
            {previous && (
              <BarButton
                label="Previous episode"
                keys={keyFor('previousEpisode')}
                onClick={() => open(previous)}
              >
                Previous
              </BarButton>
            )}
            {next && (
              <BarButton
                label="Next episode"
                keys={keyFor('nextEpisode')}
                onClick={() => open(next)}
              >
                Next
              </BarButton>
            )}
            {listButton}
            <TogetherButton />
            {settingsButton}
            <BarButton
              icon={fullscreen ? ExitFullscreenIcon : FullscreenIcon}
              label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              onClick={toggleFullscreen}
            />
          </div>
          <iframe
            key={url}
            src={url}
            title="Mega player"
            allow="autoplay; fullscreen"
            allowFullScreen
            className="min-h-0 w-full flex-1"
          />
        </div>
      );
    }

    return (
      <>
        {url && (
          <Video
            ref={vid}
            key={url}
            src={url}
            className="h-full w-full bg-black"
            autoPlay
            preload="auto"
            audio={audio}
            onAudios={setAudios}
            onClick={togglePlay}
            onDoubleClick={toggleFullscreen}
            onTimeUpdate={(e) => {
              const { currentTime, duration: length } = e.currentTarget;
              setTime(currentTime);
              position.current.time = currentTime;
              position.current.duration = length;
              if (Date.now() - position.current.savedAt > SAVE_EVERY) save();
            }}
            onProgress={(e) => {
              const { buffered: parts, currentTime } = e.currentTarget;
              for (let i = 0; i < parts.length; i += 1) {
                if (parts.start(i) <= currentTime && parts.end(i) > currentTime)
                  setBuffered(parts.end(i));
              }
            }}
            onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              el.volume = volume;
              el.muted = muted;
              el.playbackRate = speed;
              if (resumeAt.current) el.currentTime = resumeAt.current;
            }}
            onCanPlay={() => {
              setReady(true);
              setWaiting(false);
            }}
            onWaiting={() => setWaiting(true)}
            onPlaying={() => setWaiting(false)}
            onPlay={() => {
              setPlaying(true);
              setEnded(false);
            }}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              setEnded(true);
              save();
            }}
            onError={(e) => {
              resumeAt.current =
                e.currentTarget.currentTime || resumeAt.current;
              drop(server);
              playFirst(copies);
            }}
          />
        )}

        {url && ready && subtitle && (
          <Subtitles
            key={subtitle.url}
            video={vid}
            url={subtitle.url}
            raised={showBottom && !small}
            onFail={() => flash('Subtitles', "couldn't be loaded", 2500)}
          />
        )}

        <div
          className={`pointer-events-none absolute inset-0 overflow-hidden bg-black transition-opacity duration-500 ease-out ${ready ? 'opacity-0' : ''}`}
        >
          {picture && (
            <img
              key={picture}
              src={picture}
              alt=""
              referrerPolicy="no-referrer"
              className="fade-in h-full w-full scale-110 object-cover opacity-20 blur-xl"
            />
          )}
        </div>
        {!ready && small && (
          <span
            role="status"
            aria-label="Loading"
            className="absolute inset-x-1/4 top-1/2 h-1 overflow-hidden rounded-full bg-ink/20"
          >
            <span className="sweep block h-full w-1/3 rounded-full bg-ink" />
          </span>
        )}
        {!ready && !small && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col justify-center"
          >
            <ChapterCard
              cover={
                <>
                  {/* Until its cover is known, if it wasn't brought along */}
                  {!opening?.coverURL && picture && (
                    <Cover
                      src={picture}
                      title=""
                      eager
                      className="h-full w-full !rounded-lg opacity-50"
                    />
                  )}
                  {(cover || !picture) && (
                    <Cover
                      src={cover}
                      title=""
                      eager
                      className="!absolute inset-0 !rounded-lg !bg-transparent"
                    />
                  )}
                </>
              }
              above={<bdi>{film ? 'Movie' : shownTitle}</bdi>}
              heading={<bdi>{film ? shownTitle : episodeOf(t)}</bdi>}
              name={name}
            >
              <span
                aria-hidden
                className="mt-8 block h-1 w-64 overflow-hidden rounded-full bg-ink/20"
              >
                <span className="sweep block h-full w-1/3 rounded-full bg-ink" />
              </span>
              <p className="mt-3 text-[15px] text-ink/75">
                {renewing && 'Getting a new copy'}
                {!renewing &&
                  (server ? `Opening ${server}` : 'Finding a server')}
              </p>
              {renewing && (
                <p className="fade-in mt-6">
                  The old ones were removed. {site.name} is uploading another,
                  which takes a minute or two.
                </p>
              )}
              {slow && !renewing && (
                <div className="fade-in mt-6">
                  <p>This server is slow right now. It may still start.</p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {copies
                      .filter((copy) => copy.label !== server)
                      .map((copy) => (
                        <button
                          key={copy.label}
                          type="button"
                          className="btn btn-quiet"
                          onClick={() => pick(copy.label)}
                        >
                          Try {copy.label}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </ChapterCard>
          </div>
        )}
        {ready && waiting && !note && (
          <span
            role="status"
            aria-label="Buffering"
            className="late pointer-events-none absolute left-1/2 top-1/2 -ms-6 -mt-6 h-12 w-12"
          >
            <span className="block h-full w-full animate-spin rounded-full border-4 border-ink/25 border-t-ink" />
          </span>
        )}

        {!small && (
          <div
            data-bar
            className={`absolute inset-x-0 top-0 z-20 flex items-center gap-2 bg-gradient-to-b from-black/85 to-transparent px-5 pb-14 pt-5 transition-opacity duration-200 ${showTop || !ready ? '' : hidden}`}
          >
            {heading}
          </div>
        )}

        {/* Out of the way of the controls while they show */}
        {!small && (
          <div
            className={`motion-move absolute bottom-10 right-7 z-30 transition-transform duration-200 ease-out ${showBottom ? '-translate-y-24' : ''} ${settings ? 'invisible' : ''}`}
          >
            {offerNext && (
              <NextUp
                path={next}
                label={nextEp ? episodeLabel(nextEp.title) : episodeOf(next)}
                name={season?.names?.[numberOf(nextEp?.title)]}
                posterURL={nextEp?.coverURL ?? about?.posterURL ?? ''}
                seen={!!progress[keyOf(t, series)]?.watched.includes(next)}
                ended={ended && !listing}
                onPlay={() => open(next)}
                onDismiss={() => setDismissed(true)}
              />
            )}
            {offerMore && (
              <WhatNext
                id={season.id!}
                count={season.eps.length}
                source={sourceOf(t)}
                onDismiss={() => setDismissed(true)}
              />
            )}
            {ready && skip && !offerNext && !ended && (
              <button
                type="button"
                title={`Skip (${keyFor('skip')})`}
                onClick={() => seek(skip.end)}
                className="btn btn-primary rise-in h-12 px-6"
              >
                Skip {skip.kind}
              </button>
            )}
            {ready && canPass && showBottom && !offerNext && !ended && (
              <button
                type="button"
                title={`As long as most intros are (${keyFor('skip')})`}
                onClick={pass}
                className="btn btn-primary rise-in h-12 px-6"
              >
                Skip 1:25
              </button>
            )}
          </div>
        )}

        {!small && (
          <div
            data-bar
            className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-7 pb-4 pt-20 transition-opacity duration-200 ${showBottom && duration ? '' : hidden}`}
          >
            <Timeline
              src={url}
              time={time}
              duration={duration || 1}
              buffered={buffered}
              skips={skips}
              onSeek={seek}
            />
            <div className="-mx-2.5 mt-1.5 flex items-center gap-1">
              <BarButton
                icon={playing ? PauseIcon : PlayIcon}
                label={playing ? 'Pause' : 'Play'}
                keys={keyFor('play')}
                onClick={togglePlay}
              />
              <BarButton
                icon={Back5Icon}
                label="5 seconds back"
                keys={keyFor('back')}
                onClick={() => jump(-5)}
              />
              <BarButton
                icon={Forward5Icon}
                label="5 seconds forward"
                keys={keyFor('forward')}
                onClick={() => jump(5)}
              />
              <BarButton
                icon={muted || volume === 0 ? MutedIcon : VolumeIcon}
                label={muted ? 'Unmute' : 'Mute'}
                keys={keyFor('mute')}
                onClick={toggleMute}
              />
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.01}
                value={muted ? 0 : volume}
                onChange={(e) => changeVolume(Number(e.target.value), true)}
                className="h-1 w-24 cursor-pointer accent-ink"
              />
              <span className="ms-4 text-[15px] tabular-nums">
                {playTime(time)}
                <span className="text-ink/75"> / {playTime(duration)}</span>
              </span>
              <span className="flex-1" />
              {previous && (
                <BarButton
                  label="Previous episode"
                  keys={keyFor('previousEpisode')}
                  onClick={() => open(previous)}
                >
                  Previous
                </BarButton>
              )}
              {next && (
                <BarButton
                  label="Next episode"
                  keys={keyFor('nextEpisode')}
                  onClick={() => open(next)}
                >
                  Next
                </BarButton>
              )}
              {listButton}
              <TogetherButton />
              <BarButton
                tour="bar-mini"
                label="Mini player"
                hint="Goes on in the corner"
                keys={keyFor('mini')}
                onClick={() => toCorner()}
              >
                Mini
              </BarButton>
              {settingsButton}
              <BarButton
                icon={fullscreen ? ExitFullscreenIcon : FullscreenIcon}
                label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                keys={keyFor('fullscreen')}
                onClick={toggleFullscreen}
              />
            </div>
          </div>
        )}
      </>
    );
  };

  return (
    <div
      ref={container}
      role={small ? 'region' : undefined}
      aria-label={small ? 'Mini player' : undefined}
      data-mini={small ? corner.at : undefined}
      data-high={(small && pathname.startsWith('/chat')) || undefined}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...corner.handlers}
      className={`select-none overflow-hidden bg-black ${small ? 'mini group' : `fixed inset-0 z-30 ${cursor}`}`}
      onMouseMove={onMouseMove}
      onMouseLeave={() => setEdge(null)}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!failed && url && !small)
          setSettings({ x: e.clientX, y: e.clientY });
      }}
      onClick={releaseFocus}
    >
      {renderPlayer()}
      {small && (
        <MiniControls
          title={shownTitle ?? ''}
          label={label}
          share={duration ? time / duration : 0}
          playing={playing}
          ended={ended}
          skip={
            ready && skip && !ended
              ? { kind: skip.kind, onSkip: () => seek(skip.end) }
              : undefined
          }
          onToggle={failed || embedded ? undefined : togglePlay}
          onNext={offerNext ? () => open(next) : undefined}
          onOpen={fromCorner}
          onClose={() => mini.set(null)}
        />
      )}
      {!small && (
        <Together
          kind="watching"
          quiet={!showTop && !showBottom}
          here={
            shownTitle && !failed
              ? {
                  entry: {
                    path: t,
                    series: opening?.series ?? (about ? pageOf(about.key) : ''),
                    title: shownTitle,
                    label,
                    cover: ownCover,
                    movie,
                  },
                  place: time,
                  speed,
                  playing: playing || !ready,
                }
              : null
          }
        />
      )}
      {note && <Note text={note.text} detail={note.detail} />}
      {season && !small && (
        <EpisodeDrawer
          open={listing}
          title={season.title}
          eps={season.eps}
          names={season.names ?? {}}
          current={t}
          share={duration ? time / duration : 0}
          watched={progress[keyOf(t, series)]?.watched ?? []}
          onSelect={open}
          onClose={() => setListing(false)}
        />
      )}
      {settings && !small && (
        <SettingsPanel
          at={settings}
          servers={copies}
          server={server}
          onServer={pick}
          speed={speed}
          onSpeed={embedded ? undefined : setSpeed}
          audio={{ list: audios, current: audio, onPick: pickAudio }}
          subtitles={{
            list: written,
            current: subtitle,
            onPick: pickSubtitles,
          }}
          onClose={closeSettings}
        />
      )}
    </div>
  );
}
