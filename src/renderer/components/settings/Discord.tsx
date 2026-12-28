import Section from './Section';
import Setting from './Setting';
import change from './change';
import Switch from '../ui/Switch';
import { DiscordLogo } from '../ui/icons';
import { prefs } from '../../lib/store';

/** Whether it shows what one does here */
export default function Discord() {
  const settings = prefs.use();
  return (
    <Section id="discord" title="Discord" logo={DiscordLogo}>
      <Setting
        tour="discord"
        title="Show on your profile"
        hint="Friends see what you watch, read and browse, and who you chat with. A button opens titles in their Reimi."
      >
        <Switch
          label="Show on your profile"
          on={settings.discord}
          onChange={(discord) => change({ discord })}
        />
      </Setting>
    </Section>
  );
}
