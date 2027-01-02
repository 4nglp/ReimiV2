import Picks from './Picks';
import Section from './Section';
import Setting from './Setting';
import change from './change';
import Switch from '../ui/Switch';
import { prefs } from '../../lib/store';
import { sections, sourceGroups } from '../../sources/shown';

const NOTES = { AR: 'Arabic', EN: 'English', Multi: 'Multilingual' };

/** Which sources there are, and what their pages show */
export default function Browsing() {
  const settings = prefs.use();
  return (
    <Section id="sources" title="Sources">
      {sourceGroups.map(({ kind, sources }) => (
        <Setting
          key={kind}
          tour="sources-shown"
          title={`${kind.replace('Novels', 'Novel')} sources`}
          hint={
            kind === 'Anime'
              ? 'Those that are off leave the sidebar. What your library has from them still opens.'
              : `Where to look for ${kind.toLowerCase()}.`
          }
        >
          <Picks
            label={`${kind} sources`}
            options={sources.map(({ id, name, language }) => ({
              id,
              name,
              note: NOTES[language],
            }))}
            off={settings.sourcesOff}
            onChange={(sourcesOff) => change({ sourcesOff })}
          />
        </Setting>
      ))}
      <Setting
        tour="sections-shown"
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
        tour="spoilers"
        title="Hide spoilers"
        hint="Blurs the names and pictures of chapters and episodes you haven’t come to yet. A click shows one."
      >
        <Switch
          label="Hide spoilers"
          on={settings.hideSpoilers}
          onChange={(hideSpoilers) => change({ hideSpoilers })}
        />
      </Setting>
      <Setting
        title="Hide 18+ titles"
        hint="Leaves them out of Atsumaru's and Novel Phoenix's lists. A search on Novel Phoenix only knows them by name. Your library keeps what is in it."
      >
        <Switch
          label="Hide 18+ titles"
          on={settings.hideAdult}
          onChange={(hideAdult) => change({ hideAdult })}
        />
      </Setting>
    </Section>
  );
}
