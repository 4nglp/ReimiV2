import BarChoices from './BarChoices';
import { chapterKeys } from './ReaderSettings';
import { SPACINGS, WIDTHS } from './options';
import Panel, { Choice, Corner, Shortcut } from '../ui/Panel';
import { useKeyNames } from '../../lib/keys';
import { SCROLL_SPEEDS } from '../../lib/scrollSpeed';
import { prefs } from '../../lib/store';

const shortcutsWith = (
  keyFor: ReturnType<typeof useKeyNames<'reader'>>,
): Shortcut[][] => [
  [
    { what: 'Next screen', keys: [[keyFor('next')]] },
    {
      what: 'Scroll up or down',
      keys: [
        [keyFor('up'), keyFor('down')],
        ['↑', '↓'],
      ],
    },
    {
      what: 'Beginning or end',
      keys: [[keyFor('first'), keyFor('last')]],
    },
  ],
  [
    {
      what: 'Smaller or larger text',
      keys: [[keyFor('zoomOut'), keyFor('zoomIn')]],
    },
    { what: 'Back to 100%', keys: [[keyFor('zoomReset')]] },
    { what: 'Fullscreen', keys: [[keyFor('fullscreen')]] },
  ],
  chapterKeys('novel', keyFor),
];

export default function TextSettings({
  at,
  onClose,
}: {
  at: Corner;
  onClose: () => void;
}) {
  const { textSpacing, textWidth, scrollSpeed } = prefs.use();
  const keyFor = useKeyNames('reader');
  return (
    <Panel
      at={at}
      shortcuts={shortcutsWith(keyFor)}
      hint="Hold Ctrl and scroll to change the size of the text. The keys can be changed in Settings."
      onClose={onClose}
    >
      <Choice
        label="Line spacing"
        value={textSpacing}
        onChange={(value) =>
          prefs.update((all) => ({ ...all, textSpacing: value }))
        }
        options={SPACINGS}
      />
      <Choice
        label="Width"
        value={textWidth}
        onChange={(value) =>
          prefs.update((all) => ({ ...all, textWidth: value }))
        }
        options={WIDTHS}
      />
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
  );
}
