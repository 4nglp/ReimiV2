import { useState } from 'react';
import KeysDialog from './KeysDialog';
import Section from './Section';
import Setting from './Setting';
import change from './change';
import Switch from '../ui/Switch';
import { prefs } from '../../lib/store';

/** For watching */
export default function Player() {
  const settings = prefs.use();
  const [keys, setKeys] = useState(false);
  return (
    <>
      <Section id="player" title="Player">
        <Setting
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
          title="Shortcuts"
          hint="The keys for playing, volume, subtitles and episodes."
        >
          <button
            type="button"
            className="btn btn-quiet"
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
