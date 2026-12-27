import Panel, { Choice, Corner, Shortcut } from '../ui/Panel';
import { SCROLL_SPEEDS } from '../../lib/scrollSpeed';
import { prefs } from '../../lib/store';

/** The same in both readers */
export const chapterKeys = (series: string): Shortcut[] => [
  { what: 'Previous or next chapter', keys: [['V', 'N']] },
  { what: 'Chapter list', keys: [['C']] },
  { what: `Back to the ${series}`, keys: [['B']] },
  { what: 'Leave the chapter', keys: [['Esc']] },
];

const shortcuts: Shortcut[][] = [
  [
    {
      what: 'Turn the page',
      keys: [
        ['A', 'D'],
        ['←', '→'],
      ],
    },
    { what: 'Next page', keys: [['Space']] },
    {
      what: 'Scroll up or down',
      keys: [
        ['W', 'S'],
        ['↑', '↓'],
      ],
    },
    { what: 'First or last page', keys: [['Home', 'End']] },
  ],
  [
    { what: 'Zoom out or in', keys: [['−', '+']] },
    { what: 'Back to 100%', keys: [['0']] },
    { what: 'Fullscreen', keys: [['F']] },
  ],
  chapterKeys('manga'),
];

export default function ReaderSettings({
  at,
  onClose,
}: {
  at: Corner;
  onClose: () => void;
}) {
  const { mode, fit, forward, scrollSpeed } = prefs.use();
  return (
    <>
      {/* Or the click that closes the panel would turn the page too */}
      <div aria-hidden className="fixed inset-0 z-40" />
      <Panel
        at={at}
        shortcuts={shortcuts}
        hint="Hold Ctrl and scroll to zoom."
        onClose={onClose}
      >
        <Choice
          label="View"
          value={mode === 'strip' ? 'strip' : fit}
          onChange={(value) =>
            prefs.update((all) => ({
              ...all,
              ...(value === 'strip'
                ? { mode: 'strip' }
                : { mode: 'paged', fit: value }),
            }))
          }
          options={[
            { value: 'screen', label: 'Fit page' },
            { value: 'width', label: 'Fit width' },
            { value: 'strip', label: 'Strip' },
          ]}
        />
        <Choice
          label="Next page is on the"
          value={forward}
          onChange={(value) =>
            prefs.update((all) => ({ ...all, forward: value }))
          }
          options={[
            { value: 'left', label: 'Left' },
            { value: 'right', label: 'Right' },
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
    </>
  );
}
