import Panel, { Choice, Corner, Shortcut } from '../ui/Panel';
import { useKeyNames } from '../../lib/keys';
import { SCROLL_SPEEDS } from '../../lib/scrollSpeed';
import { prefs } from '../../lib/store';

type KeyFor = ReturnType<typeof useKeyNames<'reader'>>;

/** The same in both readers */
export const chapterKeys = (series: string, keyFor: KeyFor): Shortcut[] => [
  {
    what: 'Previous or next chapter',
    keys: [[keyFor('previousChapter'), keyFor('nextChapter')]],
  },
  { what: 'Chapter list', keys: [[keyFor('list')]] },
  { what: `Back to the ${series}`, keys: [[keyFor('series')]] },
  { what: 'Leave the chapter', keys: [['Esc']] },
];

const shortcutsWith = (keyFor: KeyFor): Shortcut[][] => [
  [
    {
      what: 'Turn the page',
      keys: [
        [keyFor('left'), keyFor('right')],
        ['←', '→'],
      ],
    },
    { what: 'Next page', keys: [[keyFor('next')]] },
    {
      what: 'Scroll up or down',
      keys: [
        [keyFor('up'), keyFor('down')],
        ['↑', '↓'],
      ],
    },
    {
      what: 'First or last page',
      keys: [[keyFor('first'), keyFor('last')]],
    },
  ],
  [
    {
      what: 'Zoom out or in',
      keys: [[keyFor('zoomOut'), keyFor('zoomIn')]],
    },
    { what: 'Back to 100%', keys: [[keyFor('zoomReset')]] },
    { what: 'Fullscreen', keys: [[keyFor('fullscreen')]] },
  ],
  chapterKeys('manga', keyFor),
];

export default function ReaderSettings({
  at,
  onClose,
}: {
  at: Corner;
  onClose: () => void;
}) {
  const { mode, fit, forward, scrollSpeed } = prefs.use();
  const keyFor = useKeyNames('reader');
  return (
    <>
      {/* Or the click that closes the panel would turn the page too */}
      <div aria-hidden className="fixed inset-0 z-40" />
      <Panel
        at={at}
        shortcuts={shortcutsWith(keyFor)}
        hint="Hold Ctrl and scroll to zoom. The keys can be changed in Settings."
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
