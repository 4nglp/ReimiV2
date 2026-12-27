import { chapterKeys } from './ReaderSettings';
import Panel, { Choice, Corner, Shortcut } from '../ui/Panel';
import { SCROLL_SPEEDS } from '../../lib/scrollSpeed';
import { prefs } from '../../lib/store';

const shortcuts: Shortcut[][] = [
  [
    { what: 'Next screen', keys: [['Space']] },
    {
      what: 'Scroll up or down',
      keys: [
        ['W', 'S'],
        ['↑', '↓'],
      ],
    },
    { what: 'Beginning or end', keys: [['Home', 'End']] },
  ],
  [
    { what: 'Smaller or larger text', keys: [['−', '+']] },
    { what: 'Back to 100%', keys: [['0']] },
    { what: 'Fullscreen', keys: [['F']] },
  ],
  chapterKeys('novel'),
];

export default function TextSettings({
  at,
  onClose,
}: {
  at: Corner;
  onClose: () => void;
}) {
  const { textSpacing, textWidth, scrollSpeed } = prefs.use();
  return (
    <Panel
      at={at}
      shortcuts={shortcuts}
      hint="Hold Ctrl and scroll to change the size of the text."
      onClose={onClose}
    >
      <Choice
        label="Line spacing"
        value={textSpacing}
        onChange={(value) =>
          prefs.update((all) => ({ ...all, textSpacing: value }))
        }
        options={[
          { value: 1.8, label: 'Tight' },
          { value: 2.1, label: 'Normal' },
          { value: 2.5, label: 'Loose' },
        ]}
      />
      <Choice
        label="Width"
        value={textWidth}
        onChange={(value) =>
          prefs.update((all) => ({ ...all, textWidth: value }))
        }
        options={[
          { value: 600, label: 'Narrow' },
          { value: 760, label: 'Normal' },
          { value: 1000, label: 'Wide' },
        ]}
      />
      <Choice
        label="Scroll speed"
        value={scrollSpeed}
        onChange={(value) =>
          prefs.update((all) => ({ ...all, scrollSpeed: value }))
        }
        options={SCROLL_SPEEDS}
      />
    </Panel>
  );
}
