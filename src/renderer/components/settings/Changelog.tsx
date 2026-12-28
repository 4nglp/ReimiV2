import { useState } from 'react';
import { byDay, changes, version } from '../../lib/changes';
import { welcome } from '../../lib/welcome';
import Section from './Section';
import Setting from './Setting';
import Updates from './Updates';

const FIRST = 8;

/** The version with its updates, and the last commits by day */
export default function Changelog() {
  const [all, setAll] = useState(false);
  const shown = all ? changes : changes.slice(0, FIRST);

  if (!version) return null;
  return (
    <Section id="about" title="About">
      <Updates />
      <Setting
        title="Guide"
        hint="How to find, keep, watch and read things, in a few pages."
      >
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => welcome.set('guide')}
        >
          Show guide
        </button>
      </Setting>
      <div className="flex min-h-20 items-center gap-4 px-5 py-4">
        <h3 className="flex-1 font-medium">What&apos;s new</h3>
        {changes.length > FIRST && (
          <button
            type="button"
            className="btn btn-quiet"
            aria-expanded={all}
            onClick={() => setAll(!all)}
          >
            {all ? 'Show less' : 'Show more'}
          </button>
        )}
      </div>
      {byDay(shown).map(({ day, texts }) => (
        <div
          key={day}
          className="grid gap-x-6 gap-y-2 px-5 py-4 text-sm leading-6 sm:grid-cols-[150px_minmax(0,1fr)]"
        >
          <h4 className="text-muted">{day}</h4>
          <ul className="space-y-2">
            {texts.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </div>
      ))}
    </Section>
  );
}
