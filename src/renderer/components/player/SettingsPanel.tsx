import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BackIcon, CheckIcon, NextIcon } from '../ui/icons';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

/** Either set of keys does it */
const shortcuts: { what: string; keys: string[][] }[][] = [
  [
    { what: 'Play or pause', keys: [['Space']] },
    {
      what: 'Back or forward 5 s',
      keys: [
        ['A', 'D'],
        ['←', '→'],
      ],
    },
    {
      what: 'Volume',
      keys: [
        ['S', 'W'],
        ['↓', '↑'],
      ],
    },
    { what: 'Mute', keys: [['M']] },
    { what: 'Fullscreen', keys: [['F']] },
  ],
  [
    { what: 'Skip intro or play next', keys: [['Enter']] },
    { what: 'Previous or next episode', keys: [['V', 'N']] },
    { what: 'Episode list', keys: [['E']] },
    { what: 'Back to the anime', keys: [['B']] },
  ],
];

const ROW =
  'flex h-11 w-full items-center gap-3 rounded-lg px-3 text-start text-[15px] transition-colors duration-150 hover:bg-line';

export type Corner = { x: number; y: number };
export type Server = {
  /** "Mp4upload 1080p" */
  label: string;
  /** Opens in the host's own player instead of ours */
  embed: boolean;
};

function ServerRow({
  server: { label, embed },
  active,
  onSelect,
}: {
  server: Server;
  active: boolean;
  onSelect: () => void;
}) {
  const [, name, quality] = label.match(/^(.+?)(?: (\S+))?$/) ?? ['', label];
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={ROW}
    >
      <CheckIcon
        aria-hidden
        className={`h-[18px] w-[18px] shrink-0 ${active ? '' : 'invisible'}`}
      />
      <span className={active ? 'font-medium' : ''}>{name}</span>
      {embed && <span className="text-sm text-muted">Its own player</span>}
      <span className="ms-auto text-sm tabular-nums text-muted">{quality}</span>
    </button>
  );
}

function Shortcuts({ onBack }: { onBack: () => void }) {
  return (
    <section aria-label="Shortcuts">
      <button
        type="button"
        onClick={onBack}
        className={`${ROW} mb-1 font-semibold`}
      >
        <BackIcon aria-hidden className="h-[18px] w-[18px]" />
        Shortcuts
      </button>
      {shortcuts.map((group) => (
        <dl
          key={group[0].what}
          className="border-t border-line px-3 py-2 text-[15px]"
        >
          {group.map(({ what, keys }) => (
            <div
              key={what}
              className="flex h-10 items-center justify-between gap-4"
            >
              <dt>{what}</dt>
              <dd className="flex shrink-0 gap-3">
                {keys.map((set) => (
                  <span key={set.join()} className="flex gap-1">
                    {set.map((key) => (
                      <kbd
                        key={key}
                        className="flex h-7 min-w-7 items-center justify-center rounded-md border border-b-2 border-ink/20 bg-line px-1.5 font-sans text-[13px] font-medium"
                      >
                        {key}
                      </kbd>
                    ))}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      ))}
      <p className="border-t border-line px-3 pb-1.5 pt-3 text-sm text-muted">
        Scrolling changes the volume too.
      </p>
    </section>
  );
}

/** Opens from its button, or with a right click anywhere on the video */
export default function SettingsPanel({
  at,
  servers,
  server,
  onServer,
  speed,
  onSpeed,
  onClose,
}: {
  at: Corner;
  servers: Server[];
  server: string;
  onServer: (label: string) => void;
  speed: number;
  /** Left out when the player isn't ours */
  onSpeed?: (speed: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [helping, setHelping] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, origin: '' });

  useLayoutEffect(() => {
    // offsetWidth, because the entrance transition scales the visual size
    const { offsetWidth: width, offsetHeight: height } = ref.current!;
    const above = at.y + height > window.innerHeight - 12;
    const left = Math.max(12, Math.min(at.x, window.innerWidth - width - 12));
    setPosition({
      left,
      top: above ? Math.max(12, at.y - height) : at.y,
      origin: `${at.x - left}px ${above ? '100%' : '0'}`,
    });
    ref.current!.focus();
  }, [at, helping]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (!ref.current?.contains(target) && !target.closest('[data-settings]'))
        onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Settings"
      tabIndex={-1}
      style={{
        left: position.left,
        top: position.top,
        transformOrigin: position.origin,
      }}
      onWheel={(e) => e.stopPropagation()}
      className="pop fixed z-50 max-h-[calc(100vh-24px)] w-[372px] overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface p-2 shadow-[0_16px_40px_rgb(0_0_0/0.6)] outline-none"
    >
      {helping ? (
        <Shortcuts onBack={() => setHelping(false)} />
      ) : (
        <>
          {onSpeed && (
            <section aria-label="Speed" className="mb-2 px-1 pt-1">
              <h2 className="mb-2 px-2 text-sm text-muted">Speed</h2>
              <div className="grid grid-cols-6 rounded-lg bg-paper p-1">
                {SPEEDS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={value === speed}
                    onClick={() => onSpeed(value)}
                    className={`h-9 rounded-md text-sm tabular-nums transition-colors ${value === speed ? 'bg-ink font-medium text-paper' : 'hover:bg-line'}`}
                  >
                    {value}x
                  </button>
                ))}
              </div>
            </section>
          )}
          <section aria-label="Server">
            <h2 className="mb-1 px-3 pt-2 text-sm text-muted">Server</h2>
            {servers.map((entry) => (
              <ServerRow
                key={entry.label}
                server={entry}
                active={entry.label === server}
                onSelect={() => {
                  onServer(entry.label);
                  onClose();
                }}
              />
            ))}
          </section>
          {onSpeed && (
            <div className="-mx-2 mt-2 border-t border-line px-2 pt-2">
              <button
                type="button"
                onClick={() => setHelping(true)}
                className={ROW}
              >
                Shortcuts
                <NextIcon
                  aria-hidden
                  className="ms-auto h-[18px] w-[18px] text-muted"
                />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
