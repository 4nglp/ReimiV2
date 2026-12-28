import { useState } from 'react';
import KeysDialog from './KeysDialog';
import Picker from './Picker';
import Section from './Section';
import Setting from './Setting';
import change from './change';
import { SPEEDS } from '../player/SettingsPanel';
import Segmented from '../ui/Segmented';
import Switch from '../ui/Switch';
import { useKeyNames } from '../../lib/keys';
import { prefs } from '../../lib/store';
import { languageOf } from '../../lib/subtitles';

const OFF = 'off';
/* Those that episodes have most often */
const SPOKEN = ['ja', 'en', 'es-419', 'pt-BR', 'fr', 'de', 'it'];
const WRITTEN = [
  'en',
  'ar',
  'fr',
  'de',
  'it',
  'pt-BR',
  'ru',
  'es-ES',
  'es-419',
];

/** Also one that was chosen in the player and isn't among them */
const languagesWith = (chosen: string, codes: string[]) =>
  [...new Set([...codes, chosen])].map((value) => ({
    value,
    label: languageOf(value),
  }));

/** For watching: what its own panel has, but for the server of an episode */
export default function Player() {
  const settings = prefs.use();
  const [keys, setKeys] = useState(false);
  const keyFor = useKeyNames('player');
  return (
    <>
      <Section id="player" title="Player">
        <Setting
          title="Fullscreen"
          hint={`Open episodes in fullscreen. Press ${keyFor('fullscreen')} while watching to switch.`}
        >
          <Switch
            label="Fullscreen"
            on={settings.playerFullscreen}
            onChange={(playerFullscreen) => change({ playerFullscreen })}
          />
        </Setting>
        <Setting
          tour="skip-intros"
          title="Skip intros"
          hint="Goes past the opening by itself, where viewers have marked it. New episodes often have no marks yet."
        >
          <Switch
            label="Skip intros"
            on={settings.skipIntro}
            onChange={(skipIntro) => change({ skipIntro })}
          />
        </Setting>
        <Setting
          tour="skip-credits"
          title="Skip credits"
          hint="Goes past the ending to what comes after it, or to the next episode."
        >
          <Switch
            label="Skip credits"
            on={settings.skipCredits}
            onChange={(skipCredits) => change({ skipCredits })}
          />
        </Setting>
        <Setting
          tour="audio"
          title="Audio"
          hint="Where an episode has several, as on AniZone. Japanese is taken where yours is missing."
        >
          <Picker
            label="Audio"
            value={settings.audio.language}
            options={languagesWith(settings.audio.language, SPOKEN)}
            onChange={(language) => change({ audio: { language, name: '' } })}
          />
        </Setting>
        <Setting
          tour="subtitles"
          title="Subtitles"
          hint="On AniZone. The Arabic sources have theirs in the picture. English is taken where yours are missing."
        >
          <Picker
            label="Subtitles"
            value={settings.subtitlesOn ? settings.subtitles.language : OFF}
            options={[
              { value: OFF, label: 'Off' },
              ...languagesWith(settings.subtitles.language, WRITTEN),
            ]}
            onChange={(language) =>
              change(
                language === OFF
                  ? { subtitlesOn: false }
                  : { subtitlesOn: true, subtitles: { language, name: '' } },
              )
            }
          />
        </Setting>
        <Setting title="Speed" hint="Of every episode, until you change it.">
          <Segmented
            label="Speed"
            value={settings.speed}
            onChange={(speed) => change({ speed })}
            options={SPEEDS}
          />
        </Setting>
        <Setting
          title="Shortcuts"
          hint="The keys for playing, volume, subtitles and episodes."
        >
          <button
            type="button"
            className="btn btn-quiet"
            data-tour="player-keys"
            onClick={() => setKeys(true)}
          >
            Change keys
          </button>
        </Setting>
      </Section>
      <KeysDialog set={keys ? 'player' : null} onClose={() => setKeys(false)} />
    </>
  );
}
