import Panel, { Choice, Corner, ROW, Shortcut } from '../ui/Panel';
import { CheckIcon } from '../ui/icons';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => ({
  value,
  label: `${value}x`,
}));

const shortcuts: Shortcut[][] = [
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
  return (
    <Panel
      at={at}
      shortcuts={onSpeed && shortcuts}
      hint="Scrolling changes the volume too."
      onClose={onClose}
    >
      {onSpeed && (
        <Choice
          label="Speed"
          value={speed}
          options={SPEEDS}
          onChange={onSpeed}
        />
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
    </Panel>
  );
}
