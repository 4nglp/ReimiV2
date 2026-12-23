import React, {
  useEffect,
  useRef,
  useState,
  ReactNode,
  useLayoutEffect,
} from 'react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import {
  getCopies,
  getVideo,
  getEpisodeControls,
  getMovie,
  pageURL,
} from '../../ext/animerco';
import { Copy, EpisodeControls } from '../../ext/animerco/types';
import { safeDecode, seasonTitle } from '../../lib/text';
import { resumeTime, saveWatching } from '../../lib/watching';
import { Message } from '../../components/ui/States';
import { BackIcon, NextIcon, PreviousIcon } from '../../components/ui/icons';

/** How often the position is saved while playing, in milliseconds */
const SAVE_EVERY = 5000;

function Container({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    const fs = () => !document.fullscreenElement && navigate(-1);
    document.addEventListener('fullscreenchange', fs);
    if (ref.current && !document.fullscreenElement) {
      ref.current.requestFullscreen().catch(console.error);
    }
    return () => document.removeEventListener('fullscreenchange', fs);
  }, [navigate]);
  return (
    <div
      ref={ref}
      className="h-screen w-full bg-black flex justify-center items-center overflow-hidden font-cairo"
    >
      {children}
    </div>
  );
}

interface CtxProps {
  x: number;
  y: number;
  onClose: () => void;
  copies: Copy[];
  cur: string;
  onCopy: (copy: Copy) => void;
  ep: EpisodeControls | null;
  nav: (p: string) => void;
  speed: number;
  /** Left out when the player isn't ours */
  onSpeed?: (s: number) => void;
}

function ContextMenu({
  x,
  y,
  onClose,
  copies,
  cur,
  onCopy,
  ep,
  nav,
  speed,
  onSpeed,
}: CtxProps) {
  const r = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: -1000, y: -1000 });

  useLayoutEffect(() => {
    if (r.current) {
      const rect = r.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      let adjustedX = x;
      let adjustedY = y;

      if (x + rect.width > viewportWidth) {
        adjustedX = x - rect.width;
      }

      if (y + rect.height > viewportHeight) {
        adjustedY = y - rect.height;
      }

      if (adjustedX < 0) {
        adjustedX = 10;
      }

      if (adjustedY < 0) {
        adjustedY = 10;
      }

      setPosition({ x: adjustedX, y: adjustedY });
    }
  }, [x, y]);

  useEffect(() => {
    const c = (e: MouseEvent) =>
      r.current && !r.current.contains(e.target as Node) && onClose();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', c);
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('mousedown', c);
      document.removeEventListener('keydown', k);
    };
  }, [onClose]);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      e.stopPropagation();
    };

    const menu = r.current;
    if (menu) {
      menu.addEventListener('wheel', handleWheel);
    }

    return () => {
      if (menu) {
        menu.removeEventListener('wheel', handleWheel);
      }
    };
  }, []);

  return (
    <div
      ref={r}
      style={{ left: position.x, top: position.y }}
      className="fixed z-50 min-w-[30vh] max-h-[50vh] bg-black/50 backdrop-blur-sm border border-white/20 rounded-xl shadow-xl py-3 font-cairo overflow-y-auto"
    >
      <div className="px-4 py-3 text-sm font-medium text-white border-b border-white/20 text-center">
        Servers
      </div>
      {copies.map((copy) => (
        <button
          key={copy.label}
          type="button"
          aria-pressed={copy.label === cur}
          onClick={() => {
            onCopy(copy);
            onClose();
          }}
          className={`w-full px-4 py-3 text-sm flex items-center justify-center transition ${
            copy.label === cur
              ? 'bg-white/10 text-white font-medium'
              : 'text-gray-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          {copy.label}
        </button>
      ))}
      {ep && (ep.previousEp || ep.nextEp || ep.backToDetails) && (
        <div className="border-t border-white/20 mt-2 pt-2">
          <div className="px-4 py-3 text-sm font-medium text-white border-b border-white/20 text-center">
            Navigation
          </div>
          {ep.previousEp && (
            <button
              onClick={() => nav(`/es/${ep.previousEp}`)}
              className="w-full px-4 py-3 text-sm text-gray-300 hover:bg-white/10 hover:text-white flex justify-between items-center"
            >
              <span>Previous episode</span>
              <span className="bg-white/20 px-2 py-1 rounded text-xs font-mono">
                V
              </span>
            </button>
          )}
          {ep.nextEp && (
            <button
              onClick={() => nav(`/es/${ep.nextEp}`)}
              className="w-full px-4 py-3 text-sm text-gray-300 hover:bg-white/10 hover:text-white flex justify-between items-center"
            >
              <span>Next episode</span>
              <span className="bg-white/20 px-2 py-1 rounded text-xs font-mono">
                N
              </span>
            </button>
          )}

          {ep.backToDetails && (
            <button
              onClick={() => nav(`/animerco/animes/${ep.backToDetails}`)}
              className="w-full px-4 py-3 text-sm text-gray-300 hover:bg-white/10 hover:text-white flex justify-between items-center"
            >
              <span>Back to details</span>
              <span className="bg-white/20 px-2 py-1 rounded text-xs font-mono">
                B
              </span>
            </button>
          )}
        </div>
      )}
      {onSpeed && (
        <>
          <div className="border-t border-white/20 mt-2 pt-2">
            <div className="px-4 py-3 text-sm font-medium text-white border-b border-white/20 text-center">
              Playback speed
            </div>
            <div className="px-4 py-3">
              <div className="flex items-center justify-center space-x-2 mb-2">
                <span className="text-base text-gray-300">0.5x</span>
                <input
                  type="range"
                  min="0.5"
                  max="2"
                  step="0.5"
                  value={speed}
                  onChange={(e) => onSpeed(parseFloat(e.target.value))}
                  className="flex-1 h-2 rounded-lg appearance-none cursor-pointer slider accent-white"
                  style={{
                    background: `linear-gradient(to right,
              white 0%,
              white ${((speed - 0.5) / 1.5) * 100}%,
              rgba(255,255,255,0.3) ${((speed - 0.5) / 1.5) * 100}%,
              rgba(255,255,255,0.3) 100%)`,
                  }}
                />
                <span className="text-base text-gray-300">2x</span>
              </div>
              <div className="text-center text-white text-base font-medium">
                {speed}x
              </div>
            </div>
          </div>
          <div className="border-t border-white/20 mt-2 pt-2">
            <div className="px-4 py-3 text-sm font-medium text-white border-b border-white/20 text-center">
              Keyboard shortcuts
            </div>
            <div className="px-4 py-2 text-xs text-gray-300 space-y-1">
              <div className="flex justify-between">
                <span>Play / pause</span>
                <span className="bg-white/20 px-2 py-1 rounded font-mono">
                  SPACE
                </span>
              </div>
              <div className="flex justify-between">
                <span>Forward 5 seconds</span>
                <span className="bg-white/20 px-2 py-1 rounded font-mono">
                  D / →
                </span>
              </div>
              <div className="flex justify-between">
                <span>Back 5 seconds</span>
                <span className="bg-white/20 px-2 py-1 rounded font-mono">
                  A / ←
                </span>
              </div>
              <div className="flex justify-between">
                <span>Volume up</span>
                <span className="bg-white/20 px-2 py-1 rounded font-mono">
                  W / ↑
                </span>
              </div>
              <div className="flex justify-between">
                <span>Volume down</span>
                <span className="bg-white/20 px-2 py-1 rounded font-mono">
                  S / ↓
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const fmt = (s: number) =>
  new Date(s * 1000).toISOString().substring(s >= 3600 ? 11 : 14, 19);

function PlayPauseIcon({ isPlaying }: { isPlaying: boolean }) {
  return (
    <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
      {isPlaying ? (
        <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
      ) : (
        <path d="M8 5v14l11-7z" />
      )}
    </svg>
  );
}

function SkipIcon({ direction }: { direction: 'forward' | 'backward' }) {
  return (
    <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
      {direction === 'forward' ? (
        <path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" />
      ) : (
        <path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z" />
      )}
    </svg>
  );
}

interface ProgressBarProps {
  time: number;
  duration: number;
  onSeek: (time: number) => void;
}

function ProgressBar({ time, duration, onSeek }: ProgressBarProps) {
  const progressRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewTime, setPreviewTime] = useState<number | null>(null);
  const [previewPosition, setPreviewPosition] = useState<number>(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    handleSeek(e);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!progressRef.current) return;

    const rect = progressRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(1, x / rect.width));
    const timeAtPosition = percentage * duration;

    setPreviewTime(timeAtPosition);
    setPreviewPosition(x);

    if (isDragging) {
      onSeek(timeAtPosition);
    }
  };

  const handleMouseLeave = () => {
    setPreviewTime(null);
    if (isDragging) {
      setIsDragging(false);
    }
  };

  const handleSeek = (e: React.MouseEvent) => {
    if (!progressRef.current) return;

    const rect = progressRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(1, x / rect.width));
    const newTime = percentage * duration;

    onSeek(newTime);
  };

  useEffect(() => {
    const handleMouseUp = () => {
      setIsDragging(false);
    };

    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (isDragging && progressRef.current) {
        const rect = progressRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const percentage = Math.max(0, Math.min(1, x / rect.width));
        const newTime = percentage * duration;
        onSeek(newTime);
      }
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleGlobalMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleGlobalMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, duration, onSeek]);

  const progressPercentage = duration > 0 ? (time / duration) * 100 : 0;

  return (
    <div className="relative">
      {previewTime !== null && (
        <div
          className="absolute bottom-6 bg-black/80 text-white px-2 py-1 rounded text-lg pointer-events-none z-10 transform -translate-x-1/2 font-cairo"
          style={{ left: previewPosition }}
        >
          {fmt(previewTime)}
        </div>
      )}
      <div
        ref={progressRef}
        className="w-full h-2 bg-white/30 rounded-full cursor-pointer relative overflow-hidden"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div
          className="h-full bg-white rounded-full transition-all duration-200 ease-out"
          style={{
            width: `${progressPercentage}%`,
            transitionProperty: isDragging ? 'none' : 'width',
          }}
        />
        <div
          className="absolute top-1/2 w-4 h-4 bg-white rounded-full shadow-lg transform -translate-y-1/2 -translate-x-1/2 transition-all duration-200 ease-out opacity-0 hover:opacity-100 pointer-events-none"
          style={{
            left: `${progressPercentage}%`,
            opacity: isDragging ? 1 : undefined,
          }}
        />
      </div>
    </div>
  );
}

export default function Mp4(): JSX.Element {
  const { t } = useParams();
  const movie = useLocation().pathname.startsWith('/es/movies/');
  const kind = movie ? 'movies' : 'episodes';
  const navigate = useNavigate();
  const [url, setUrl] = useState('');
  const [copies, setCopies] = useState<Copy[]>([]);
  const [cur, setCur] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [ep, setEp] = useState<EpisodeControls | null>(null);
  const [ctx, setCtx] = useState<{ x: number; y: number } | null>(null);
  const [showTitle, setShowTitle] = useState(false);
  const [showCtrl, setShowCtrl] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [vol, setVol] = useState(1);
  const [showVol, setShowVol] = useState(false);
  const [skipMsg, setSkipMsg] = useState<string | null>(null);
  const [hideCur, setHideCur] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  const box = useRef<HTMLDivElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const volTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const curTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Copies already tried, so a broken one isn't picked again by itself */
  const tried = useRef(new Set<string>());
  /** Where to continue after changing to another copy */
  const resumeAt = useRef(0);
  /** Goes up with every request, so a late answer to an old one is ignored */
  const request = useRef(0);
  /** What is playing, for the Continue watching list */
  const about = useRef<{
    key: string;
    title: string;
    posterURL: string;
    next?: string;
  } | null>(null);
  const position = useRef({ time: 0, duration: 0, savedAt: 0 });
  const latest = useRef(t);
  latest.current = t;

  const save = () => {
    if (!t || !about.current) return;
    const { key, ...rest } = about.current;
    const { time: at, duration } = position.current;
    position.current.savedAt = Date.now();
    saveWatching(key, { ...rest, path: t, time: at, duration });
  };

  const flash = (text: string, duration: number) => {
    setSkipMsg(text);
    if (skipTimer.current) clearTimeout(skipTimer.current);
    skipTimer.current = setTimeout(() => setSkipMsg(null), duration);
  };

  const drop = (label: string) =>
    setCopies((list) => list.filter((entry) => entry.label !== label));

  /** Plays the best copy that still works */
  const playFirst = async (list: Copy[]) => {
    request.current += 1;
    const id = request.current;
    for (const copy of list.filter(({ label }) => !tried.current.has(label))) {
      tried.current.add(copy.label);
      try {
        const next = await getVideo(copy);
        if (id !== request.current) return;
        setUrl(next);
        setCur(copy.label);
        return;
      } catch (error) {
        console.error(error);
        if (id !== request.current) return;
        drop(copy.label);
      }
    }
    setErr('No copy could be played');
  };

  const load = async () => {
    if (!t) {
      setErr('Episode ID missing');
      setLoading(false);
      return;
    }
    request.current += 1;
    const id = request.current;
    setLoading(true);
    setErr('');
    tried.current.clear();
    resumeAt.current = resumeTime(t);
    try {
      const list = await getCopies(t, kind);
      if (id !== request.current) return;
      setCopies(list);
      await playFirst(list);
    } catch {
      if (latest.current === t) setErr('Failed to load video');
    }
    // Another episode may have been opened meanwhile
    if (latest.current === t) setLoading(false);
  };

  const pick = async ({ label }: Copy) => {
    if (!t || label === cur) return;
    request.current += 1;
    const id = request.current;
    flash(label, 1500);
    try {
      // The addresses may have expired since the episode was opened
      const copy = (await getCopies(t, kind)).find(
        (entry) => entry.label === label,
      );
      if (!copy) throw new Error('Copy is gone');
      const next = await getVideo(copy);
      if (id !== request.current) return;
      tried.current.add(label);
      resumeAt.current = vid.current?.currentTime ?? resumeAt.current;
      setUrl(next);
      setCur(label);
    } catch (error) {
      console.error(error);
      if (id !== request.current) return;
      drop(label);
      flash(`${label} was removed`, 2500);
    }
  };

  const loadEp = async () => {
    if (!t) return;
    try {
      if (movie) {
        const { title, posterURL, bannerURL } = await getMovie(t);
        if (latest.current !== t) return;
        about.current = {
          key: `movies/${t}`,
          title,
          posterURL: bannerURL || posterURL,
        };
        return;
      }
      const controls = await getEpisodeControls(t);
      if (latest.current !== t) return;
      setEp(controls);
      if (!controls.backToDetails) return;
      about.current = {
        key: `animes/${safeDecode(controls.backToDetails)}`,
        title: seasonTitle(controls.epTitle.replace(/\s*الحلقة.*$/, '')),
        posterURL: controls.posterURL,
        next: safeDecode(controls.nextEp) || undefined,
      };
    } catch (error) {
      console.error(error);
    }
  };

  const volOverlay = (next: number) => {
    setVol(next);
    setShowVol(true);
    if (volTimer.current) clearTimeout(volTimer.current);
    volTimer.current = setTimeout(() => setShowVol(false), 1500);
  };

  const wheel = (e: WheelEvent) => {
    if (!vid.current) return;
    e.preventDefault();
    setVol((prev) => {
      const next = Math.max(0, Math.min(1, prev - Math.sign(e.deltaY) * 0.05));
      if (vid.current) vid.current.volume = next;
      volOverlay(next);
      return next;
    });
  };

  const togglePlay = () => {
    if (!vid.current) return;
    if (vid.current.paused) {
      vid.current.play();
    } else {
      vid.current.pause();
    }
  };

  const setPlaybackSpeed = (newSpeed: number) => {
    setSpeed(newSpeed);
    if (vid.current) {
      vid.current.playbackRate = newSpeed;
    }
  };

  const jump = (sec: number) => {
    if (!vid.current) return;
    const next = Math.max(0, Math.min(dur, vid.current.currentTime + sec));
    vid.current.currentTime = next;
    setTime(next);
    flash(`${sec > 0 ? '+' : ''}${sec}s`, 600);
  };

  const adjustVolume = (delta: number) => {
    if (!vid.current) return;
    const next = Math.max(0, Math.min(1, vid.current.volume + delta));
    vid.current.volume = next;
    volOverlay(next);
  };

  const mouseMove = (e: React.MouseEvent) => {
    if (!box.current) return;
    const r = box.current.getBoundingClientRect();
    const y = e.clientY - r.top;
    const h = r.height;
    setShowTitle(y <= h * 0.1);
    setShowCtrl(y >= h * 0.85);
    setHideCur(false);
    if (curTimer.current) clearTimeout(curTimer.current);
    curTimer.current = setTimeout(() => setHideCur(true), 1000);
  };

  const seek = (newTime: number) => {
    if (!vid.current) return;
    vid.current.currentTime = newTime;
    setTime(newTime);
  };

  useEffect(() => {
    load();
    loadEp();
    return () => {
      if (position.current.time > 0) save();
      about.current = null;
      position.current = { time: 0, duration: 0, savedAt: 0 };
    };
  }, [t]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // Another player is showing: only moving between episodes is ours
      if (!vid.current && !['KeyN', 'KeyV', 'KeyB'].includes(e.code)) return;
      if (
        [
          'Space',
          'ArrowRight',
          'ArrowLeft',
          'ArrowUp',
          'ArrowDown',
          'KeyW',
          'KeyS',
          'KeyA',
          'KeyD',
          'KeyN',
          'KeyV',
          'KeyB',
        ].includes(e.code)
      ) {
        e.preventDefault();
      }
      if (e.code === 'Space') {
        togglePlay();
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        jump(5);
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        jump(-5);
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        adjustVolume(0.1);
      }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        adjustVolume(-0.1);
      }
      if (e.code === 'KeyN' && ep?.nextEp) {
        navigate(`/es/${ep.nextEp}`);
      }
      if (e.code === 'KeyV' && ep?.previousEp) {
        navigate(`/es/${ep.previousEp}`);
      }
      if (e.code === 'KeyB' && ep?.backToDetails) {
        navigate(`/animerco/animes/${ep.backToDetails}`);
      }
    };

    document.addEventListener('keydown', key);
    document.addEventListener('wheel', wheel, { passive: false });
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('wheel', wheel);
      if (volTimer.current) clearTimeout(volTimer.current);
      if (curTimer.current) clearTimeout(curTimer.current);
      if (skipTimer.current) clearTimeout(skipTimer.current);
    };
  }, [dur, ep, navigate]);

  const embedded = copies.some(({ label, embed }) => embed && label === cur);

  // Its player doesn't say how far it is, only that it was opened.
  useEffect(() => {
    if (!embedded) return undefined;
    const timer = setTimeout(save, SAVE_EVERY);
    return () => clearTimeout(timer);
  }, [embedded, url]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-black">
        <div className="animate-spin h-10 w-10 rounded-full border-4 border-white border-t-transparent" />
      </div>
    );
  }

  if (err) {
    return (
      <div className="px-8">
        <Message
          title={`This ${movie ? 'movie' : 'episode'} can't be played here`}
          action={
            <div className="flex gap-3">
              <a
                href={pageURL(t ?? '', kind)}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
              >
                Watch on Animerco
              </a>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => navigate(-1)}
              >
                Go back
              </button>
            </div>
          }
        >
          Its videos were removed from the servers Reimi can play. Animerco may
          still have it on another one, which opens in your browser.
        </Message>
      </div>
    );
  }

  const menu = ctx && (
    <ContextMenu
      x={ctx.x}
      y={ctx.y}
      onClose={() => setCtx(null)}
      copies={copies}
      cur={cur}
      onCopy={pick}
      ep={ep}
      nav={navigate}
      speed={speed}
      onSpeed={embedded ? undefined : setPlaybackSpeed}
    />
  );

  if (embedded) {
    return (
      <Container>
        <div className="flex h-full w-full flex-col">
          {/* Above the player, which keeps the mouse and keys to itself */}
          <div className="flex h-14 shrink-0 items-center gap-2 px-4">
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => navigate(-1)}
            >
              <BackIcon aria-hidden className="h-[18px] w-[18px]" />
              Back
            </button>
            <p className="min-w-0 flex-1 truncate px-2 font-semibold">
              <bdi>{ep?.epTitle}</bdi>
            </p>
            {ep?.previousEp && (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => navigate(`/es/${ep.previousEp}`)}
              >
                <PreviousIcon aria-hidden className="-ms-1 h-4 w-4" />
                Previous
              </button>
            )}
            {ep?.nextEp && (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => navigate(`/es/${ep.nextEp}`)}
              >
                Next
                <NextIcon aria-hidden className="-me-1 h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              className="btn btn-quiet"
              onClick={(e) => setCtx({ x: e.clientX, y: e.clientY })}
            >
              {cur}
            </button>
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
        {skipMsg && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
            <span className="rounded-lg bg-black/60 px-8 py-4 text-4xl font-bold text-white">
              {skipMsg}
            </span>
          </div>
        )}
        {menu}
      </Container>
    );
  }

  return (
    <Container>
      <div
        ref={box}
        className={`aspect-video w-full rounded-xl overflow-hidden bg-black relative ${
          hideCur ? 'cursor-none' : ''
        }`}
        onMouseMove={mouseMove}
        onMouseLeave={() => {
          setShowTitle(false);
          setShowCtrl(false);
          setHideCur(false);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setCtx({ x: e.clientX, y: e.clientY });
        }}
        onClick={(e) => {
          if (e.target === vid.current) togglePlay();
        }}
      >
        {showTitle && ep?.epTitle && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
            <span className="bg-black/50 backdrop-blur-sm text-white px-4 py-1 rounded-xl text-lg font-semibold whitespace-nowrap max-w-[90vw] overflow-hidden text-ellipsis font-cairo shadow-xl border border-white/20">
              {ep.epTitle}
            </span>
          </div>
        )}

        {showVol && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none">
            <span className="bg-black/60 text-white text-4xl px-8 py-4 rounded-lg font-bold">
              {Math.round(vol * 100)}%
            </span>
          </div>
        )}

        {skipMsg && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none">
            <span className="bg-black/60 text-white text-4xl px-8 py-4 rounded-lg font-bold">
              {skipMsg}
            </span>
          </div>
        )}

        <video
          ref={vid}
          key={url}
          src={url}
          className="w-full h-full bg-black"
          autoPlay
          preload="metadata"
          controls={false}
          onTimeUpdate={(e) => {
            const { currentTime, duration } = e.currentTarget;
            setTime(currentTime);
            position.current.time = currentTime;
            position.current.duration = duration;
            if (Date.now() - position.current.savedAt > SAVE_EVERY) save();
          }}
          onDurationChange={(e) => setDur(e.currentTarget.duration)}
          onLoadedMetadata={(e) => {
            setDur(e.currentTarget.duration);
            setVol(e.currentTarget.volume);
            e.currentTarget.playbackRate = speed;
            if (resumeAt.current)
              e.currentTarget.currentTime = resumeAt.current;
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onError={(e) => {
            resumeAt.current = e.currentTarget.currentTime || resumeAt.current;
            drop(cur);
            playFirst(copies);
          }}
        />

        {showCtrl && dur > 0 && (
          <div className="absolute bottom-0 left-4 right-4 z-20">
            <div className="bg-black/50 backdrop-blur-sm rounded-t-lg p-3">
              <div className="mb-3">
                <ProgressBar time={time} duration={dur} onSeek={seek} />
              </div>
              <div className="flex justify-between items-center text-white">
                <span className="text-lg">{fmt(time)}</span>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => jump(-5)}
                    className="p-2 hover:bg-white/20 rounded-full transition-colors"
                    title="Skip back 5 seconds"
                  >
                    <SkipIcon direction="backward" />
                  </button>
                  <button
                    onClick={togglePlay}
                    className="p-2 hover:bg-white/20 rounded-full transition-colors"
                    title={isPlaying ? 'Pause' : 'Play'}
                  >
                    <PlayPauseIcon isPlaying={isPlaying} />
                  </button>
                  <button
                    onClick={() => jump(5)}
                    className="p-2 hover:bg-white/20 rounded-full transition-colors"
                    title="Skip forward 5 seconds"
                  >
                    <SkipIcon direction="forward" />
                  </button>
                </div>
                <span className="text-lg">{fmt(dur)}</span>
              </div>
            </div>
          </div>
        )}

        {menu}
      </div>
    </Container>
  );
}
