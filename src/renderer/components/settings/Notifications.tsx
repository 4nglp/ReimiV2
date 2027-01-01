import Section from './Section';
import Setting from './Setting';
import change from './change';
import Switch from '../ui/Switch';
import { prefs } from '../../lib/store';

/** What is worth one */
export default function Notifications() {
  const settings = prefs.use();
  return (
    <Section id="notifications" title="Notifications">
      <Setting
        tour="notify-new"
        title="New chapters and episodes"
        hint="Looks for new ones of every title in your library while Reimi is open."
      >
        <Switch
          label="New chapters and episodes"
          on={settings.notifyReleases}
          onChange={(notifyReleases) => change({ notifyReleases })}
        />
      </Setting>
      <Setting
        title="Friends come online"
        hint="Those you follow who follow you back."
      >
        <Switch
          label="Friends come online"
          on={settings.notifyOnline}
          onChange={(notifyOnline) => change({ notifyOnline })}
        />
      </Setting>
      <Setting
        title="Mentions and replies"
        hint="When someone writes @ and your username in the chat of everyone, or replies to you there."
      >
        <Switch
          label="Mentions and replies"
          on={settings.notifyMentions}
          onChange={(notifyMentions) => change({ notifyMentions })}
        />
      </Setting>
      <Setting
        title="Messages from friends"
        hint="Not what is said in the chat of everyone."
      >
        <Switch
          label="Messages from friends"
          on={settings.notifyMessages}
          onChange={(notifyMessages) => change({ notifyMessages })}
        />
      </Setting>
      <Setting
        title="Watching and reading together"
        hint="When a friend asks you to join them."
      >
        <Switch
          label="Watching and reading together"
          on={settings.notifyTogether}
          onChange={(notifyTogether) => change({ notifyTogether })}
        />
      </Setting>
      <Setting
        tour="notify-windows"
        title="Windows notifications"
        hint="While you are in another app, Windows shows them instead. Reimi has to be open."
      >
        <Switch
          label="Windows notifications"
          on={settings.notifySystem}
          onChange={(notifySystem) => change({ notifySystem })}
        />
      </Setting>
    </Section>
  );
}
