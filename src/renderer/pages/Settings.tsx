import { useState } from 'react';
import Account from '../components/settings/Account';
import AniList from '../components/settings/AniList';
import Changelog from '../components/settings/Changelog';
import KeysDialog from '../components/settings/KeysDialog';
import Picks from '../components/settings/Picks';
import Section from '../components/settings/Section';
import Setting from '../components/settings/Setting';
import Dialog from '../components/ui/Dialog';
import Segmented from '../components/ui/Segmented';
import Switch from '../components/ui/Switch';
import { DiscordLogo } from '../components/ui/icons';
import { KeySet, useKeyNames } from '../lib/keys';
import { SCROLL_SPEEDS } from '../lib/scrollSpeed';
import { prefs, progress } from '../lib/store';
import { sections, sourceGroups } from '../sources/shown';

export default function Settings() {
  const settings = prefs.use();
  const history = Object.keys(progress.use()).length;
  const [clearing, setClearing] = useState(false);
  const [keysOf, setKeysOf] = useState<KeySet | null>(null);
  const keyFor = useKeyNames('reader');
  const change = (next: Partial<typeof settings>) =>
    prefs.update((current) => ({ ...current, ...next }));

  return (
    <div className="max-w-5xl px-8 pb-16 pt-6">
      <h1 className="font-heading text-3xl font-semibold">Settings</h1>

      <Account />

      <Section title="Reader">
        <Setting
          title="View"
          hint="One page at a time, or one long strip you scroll."
        >
          <Segmented
            label="View"
            value={settings.mode}
            onChange={(mode) => change({ mode })}
            options={[
              { value: 'paged', label: 'Pages' },
              { value: 'strip', label: 'Strip' },
            ]}
          />
        </Setting>
        <Setting
          title="Next page"
          hint="The arrow key and side of the screen that move you forward."
        >
          <Segmented
            label="Next page"
            value={settings.forward}
            onChange={(forward) => change({ forward })}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'right', label: 'Right' },
            ]}
          />
        </Setting>
        <Setting
          title="Scroll speed"
          hint="How far the wheel and the keys move a page, manga and novels alike."
        >
          <Segmented
            label="Scroll speed"
            value={settings.scrollSpeed}
            onChange={(scrollSpeed) => change({ scrollSpeed })}
            options={SCROLL_SPEEDS}
          />
        </Setting>
        <Setting
          title="Fullscreen"
          hint={`Open chapters in fullscreen. Press ${keyFor('fullscreen')} while reading to switch.`}
        >
          <Switch
            label="Fullscreen"
            on={settings.fullscreen}
            onChange={(fullscreen) => change({ fullscreen })}
          />
        </Setting>
        <Setting
          title="Delete downloads after reading"
          hint="Removes a downloaded chapter once you finish it and leave it."
        >
          <Switch
            label="Delete downloads after reading"
            on={settings.deleteRead}
            onChange={(deleteRead) => change({ deleteRead })}
          />
        </Setting>
        <Setting
          title="Reading history"
          hint="Chapters you finished and the page you stopped on."
        >
          <button
            type="button"
            className="btn btn-quiet"
            disabled={history === 0}
            onClick={() => setClearing(true)}
          >
            Clear history
          </button>
        </Setting>
      </Section>

      <Section title="Player">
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
      </Section>

      <Section title="Shortcuts">
        <Setting
          title="Reader"
          hint="The keys for pages, zoom and chapters, in manga and novels."
        >
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setKeysOf('reader')}
          >
            Change keys
          </button>
        </Setting>
        <Setting
          title="Player"
          hint="The keys for playing, volume, subtitles and episodes."
        >
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setKeysOf('player')}
          >
            Change keys
          </button>
        </Setting>
      </Section>
      <KeysDialog set={keysOf} onClose={() => setKeysOf(null)} />

      <Section title="Browsing">
        {sourceGroups.map(({ kind, sources }) => (
          <Setting
            key={kind}
            title={`${kind.replace('Novels', 'Novel')} sources`}
            hint={
              kind === 'Anime'
                ? 'Those that are off leave the sidebar. What your library has from them still opens.'
                : `Where to look for ${kind.toLowerCase()}.`
            }
          >
            <Picks
              label={`${kind} sources`}
              options={sources}
              off={settings.sourcesOff}
              onChange={(sourcesOff) => change({ sourcesOff })}
            />
          </Setting>
        ))}
        <Setting
          title="On the sources' pages"
          hint="The sections every source's page is made of."
        >
          <Picks
            label="Sections"
            options={sections}
            off={settings.sectionsOff}
            onChange={(sectionsOff) => change({ sectionsOff })}
          />
        </Setting>
        <Setting
          title="Hide 18+ titles"
          hint="Leaves them out of Atsumaru's lists and search. Your library keeps what is in it."
        >
          <Switch
            label="Hide 18+ titles"
            on={settings.hideAdult}
            onChange={(hideAdult) => change({ hideAdult })}
          />
        </Setting>
      </Section>

      <Section title="Notifications">
        <Setting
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
          title="Messages from friends"
          hint="Not what is said in the chat of everyone."
        >
          <Switch
            label="Messages from friends"
            on={settings.notifyMessages}
            onChange={(notifyMessages) => change({ notifyMessages })}
          />
        </Setting>
      </Section>

      <AniList />

      <Section title="Discord" logo={DiscordLogo}>
        <Setting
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

      <Changelog />

      <Dialog
        open={clearing}
        onClose={() => setClearing(false)}
        title="Clear reading history"
      >
        <p className="mb-6 leading-7 text-muted">
          You will lose your place and the read marks in every manga. This can't
          be undone, and also counts for your other computers if you are logged
          in. Your library is not affected.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              progress.set({});
              setClearing(false);
            }}
          >
            Clear history
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setClearing(false)}
          >
            Cancel
          </button>
        </div>
      </Dialog>
    </div>
  );
}
