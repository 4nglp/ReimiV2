import BarChoices from './BarChoices';
import { SIDES, VIEWS, asView, viewOf } from './options';
import Panel, { Choice, Corner, Shortcut } from '../ui/Panel';
import { useKeyNames } from '../../lib/keys';
import { SCROLL_SPEEDS } from '../../lib/scrollSpeed';
import { Shown, changeView } from '../../lib/readerView';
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
  series,
  shown,
  onClose,
}: {
  at: Corner;
  /** `<source>/<manga>` */
  series: string;
  shown: Shown;
  onClose: () => void;
}) {
  const { scrollSpeed, fitToType } = prefs.use();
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
          value={viewOf(shown)}
          onChange={(view) => changeView(series, asView(view))}
          options={VIEWS}
        />
        <Choice
          label="Next page is on the"
          value={shown.forward}
          onChange={(forward) => changeView(series, { forward })}
          options={SIDES}
        />
        {fitToType && (
          <p className="px-3 pb-2 text-[13px] leading-5 text-muted">
            Both are kept for this title only.
          </p>
        )}
        <Choice
          label="Scroll speed"
          value={scrollSpeed}
          onChange={(value) =>
            prefs.update((all) => ({ ...all, scrollSpeed: value }))
          }
          options={SCROLL_SPEEDS}
        />
        <BarChoices />
      </Panel>
    </>
  );
}
