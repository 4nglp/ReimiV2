import { useState } from 'react';
import Panel, { Choice, Corner, PanelHead, ROW, Shortcut } from '../ui/Panel';
import { useKeyNames } from '../../lib/keys';
import { prefs } from '../../lib/store';
import { Track, languageOf } from '../../lib/subtitles';

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => ({
  value,
  label: `${value}x`,
}));

const shortcutsWith = (
  keyFor: ReturnType<typeof useKeyNames<'player'>>,
): Shortcut[][] => [
  [
    { what: 'Play or pause', keys: [[keyFor('play')]] },
    {
      what: 'Back or forward 5 s',
      keys: [
        [keyFor('back'), keyFor('forward')],
        ['←', '→'],
      ],
    },
    {
      what: 'Volume',
      keys: [
        [keyFor('quieter'), keyFor('louder')],
        ['↓', '↑'],
      ],
    },
    { what: 'Mute', keys: [[keyFor('mute')]] },
    { what: 'Subtitles on or off', keys: [[keyFor('subtitles')]] },
    { what: 'Fullscreen', keys: [[keyFor('fullscreen')]] },
  ],
  [
    { what: 'Skip intro or play next', keys: [[keyFor('skip')]] },
    { what: 'Go to 10% up to 90%', keys: [['1', '9']] },
    {
      what: 'Previous or next episode',
      keys: [[keyFor('previousEpisode'), keyFor('nextEpisode')]],
    },
    { what: 'Episode list', keys: [[keyFor('list')]] },
    { what: 'Back to the anime', keys: [[keyFor('series')]] },
  ],
];

const PICKED = `${ROW} bg-ink font-medium text-paper hover:!bg-ink`;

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
      className={active ? PICKED : ROW}
    >
      <span>{name}</span>
      {embed && <span className="text-sm opacity-60">Its own player</span>}
      <span className="ms-auto text-sm tabular-nums opacity-60">{quality}</span>
    </button>
  );
}

/** Its language too, where its name doesn't say it */
function TrackRow({
  track: { name, language },
  active,
  onSelect,
}: {
  track: Track;
  active: boolean;
  onSelect: () => void;
}) {
  const spoken = languageOf(language);
  const said = name
    .toLowerCase()
    .includes(languageOf(language.split('-')[0]).toLowerCase());
  return (
    <button
      ref={(el) => {
        if (active) el?.scrollIntoView({ block: 'nearest' });
      }}
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={active ? PICKED : ROW}
    >
      <bdi className="truncate">{name || spoken}</bdi>
      {name && !said && (
        <span className="ms-auto shrink-0 text-sm opacity-60">{spoken}</span>
      )}
    </button>
  );
}

/** What can be heard or read, and which of it is */
export type Tracks = {
  list: Track[];
  current?: Track;
  /** Subtitles can be off, too */
  onPick: (track?: Track) => void;
};

/** Opens the page with all of them */
function TracksRow({
  name,
  current,
  onOpen,
}: {
  name: string;
  current?: Track;
  onOpen: () => void;
}) {
  return (
    <button type="button" onClick={onOpen} className={ROW}>
      {name}
      <span className="ms-auto truncate text-sm text-muted">
        {current ? languageOf(current.language) : 'Off'}
      </span>
    </button>
  );
}

function Toggle({
  name,
  on,
  onChange,
}: {
  name: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={ROW}
    >
      {name}
      <span className={`ms-auto text-sm ${on ? 'font-medium' : 'text-muted'}`}>
        {on ? 'On' : 'Off'}
      </span>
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
  audio,
  subtitles,
  onClose,
}: {
  at: Corner;
  servers: Server[];
  server: string;
  onServer: (label: string) => void;
  speed: number;
  /** Left out when the player isn't ours */
  onSpeed?: (speed: number) => void;
  /** Empty where they are part of the video */
  audio: Tracks;
  subtitles: Tracks;
  onClose: () => void;
}) {
  const { skipIntro, skipCredits } = prefs.use();
  const keyFor = useKeyNames('player');
  const [page, setPage] = useState<'Audio' | 'Subtitles' | null>(null);
  if (page) {
    const { list, current, onPick } = page === 'Audio' ? audio : subtitles;
    const pick = (track?: Track) => {
      onPick(track);
      onClose();
    };
    return (
      <Panel at={at} view={page} onClose={onClose}>
        <PanelHead name={page} onBack={() => setPage(null)} />
        {page === 'Subtitles' && (
          <button
            type="button"
            aria-pressed={!current}
            onClick={() => pick()}
            className={current ? ROW : PICKED}
          >
            Off
          </button>
        )}
        {list.map((track, i) => (
          <TrackRow
            // Two can have the same name.
            // eslint-disable-next-line react/no-array-index-key
            key={`${track.language} ${track.name} ${i}`}
            track={track}
            active={track === current}
            onSelect={() => pick(track)}
          />
        ))}
      </Panel>
    );
  }
  return (
    <Panel
      at={at}
      shortcuts={onSpeed && shortcutsWith(keyFor)}
      hint="Scrolling changes the volume too. The keys can be changed in Settings."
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
      {onSpeed && (
        <>
          <Toggle
            name="Skip intros"
            on={skipIntro}
            onChange={(on) =>
              prefs.update((all) => ({ ...all, skipIntro: on }))
            }
          />
          <Toggle
            name="Skip credits"
            on={skipCredits}
            onChange={(on) =>
              prefs.update((all) => ({ ...all, skipCredits: on }))
            }
          />
        </>
      )}
      {audio.list.length > 1 && (
        <TracksRow
          name="Audio"
          current={audio.current}
          onOpen={() => setPage('Audio')}
        />
      )}
      {subtitles.list.length > 0 && (
        <TracksRow
          name="Subtitles"
          current={subtitles.current}
          onOpen={() => setPage('Subtitles')}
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
