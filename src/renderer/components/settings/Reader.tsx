import { useState } from 'react';
import KeysDialog from './KeysDialog';
import Section from './Section';
import Setting from './Setting';
import change from './change';
import {
  ACROSS,
  BAR_PLACES,
  SIDES,
  UPRIGHT,
  VIEWS,
  asView,
  viewOf,
} from '../reader/options';
import Dialog from '../ui/Dialog';
import Segmented from '../ui/Segmented';
import Switch from '../ui/Switch';
import { useKeyNames } from '../../lib/keys';
import { isUpright, placeOf } from '../../lib/readerBar';
import { SCROLL_SPEEDS } from '../../lib/scrollSpeed';
import { prefs, progress } from '../../lib/store';

/** For manga, and what novels share with it */
export default function Reader() {
  const settings = prefs.use();
  const barAt = placeOf(settings);
  const history = Object.keys(progress.use()).length;
  const [clearing, setClearing] = useState(false);
  const [keys, setKeys] = useState(false);
  const keyFor = useKeyNames('reader');
  return (
    <>
      <Section id="reader" title="Reader">
        <Setting
          tour="reader-fit"
          title="Open each title the way it was made"
          hint="Manhwa and manhua as one long strip, manga from right to left. What you change while reading is kept for that title."
        >
          <Switch
            label="Open each title the way it was made"
            on={settings.fitToType}
            onChange={(fitToType) => change({ fitToType })}
          />
        </Setting>
        <Setting
          tour="reader-view"
          title="View"
          hint={
            settings.fitToType
              ? 'For manga: the whole page, a page as wide as the window, or one long strip.'
              : 'The whole page, a page as wide as the window, or one long strip you scroll.'
          }
        >
          <Segmented
            label="View"
            value={viewOf(settings)}
            onChange={(view) => change(asView(view))}
            options={VIEWS}
          />
        </Setting>
        <Setting
          tour="reader-next"
          title="Next page"
          hint={
            settings.fitToType
              ? 'The arrow key and side that move you forward, where a title’s type isn’t known.'
              : 'The arrow key and side of the screen that move you forward.'
          }
        >
          <Segmented
            label="Next page"
            value={settings.forward}
            onChange={(forward) => change({ forward })}
            options={SIDES}
          />
        </Setting>
        <Setting
          tour="reader-speed"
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
          tour="reader-bar"
          title="Progress bar"
          hint={
            barAt === 'hidden'
              ? 'The page has all the room. Your place is beside the buttons at the bottom edge.'
              : 'The edge it is at, in manga and novels. It never covers the page.'
          }
        >
          <Segmented
            label="Progress bar"
            value={barAt}
            onChange={(place) => change({ barAt: place })}
            options={BAR_PLACES}
          />
        </Setting>
        {barAt !== 'hidden' && (
          <Setting
            title="Progress bar fills"
            hint={
              isUpright(barAt)
                ? 'Where a chapter begins on it.'
                : 'Automatic goes the way the pages do.'
            }
          >
            {isUpright(barAt) ? (
              <Segmented
                label="Progress bar fills"
                value={settings.barDown}
                onChange={(barDown) => change({ barDown })}
                options={UPRIGHT}
              />
            ) : (
              <Segmented
                label="Progress bar fills"
                value={settings.barAcross}
                onChange={(barAcross) => change({ barAcross })}
                options={ACROSS}
              />
            )}
          </Setting>
        )}
        <Setting
          tour="recap"
          title="Remind me where I was"
          hint="After two weeks away from a title, its last pages are shown again before you go on."
        >
          <Switch
            label="Remind me where I was"
            on={settings.recap}
            onChange={(recap) => change({ recap })}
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
          title="Shortcuts"
          hint="The keys for pages, zoom and chapters, in manga and novels."
        >
          <button
            type="button"
            className="btn btn-quiet"
            data-tour="reader-keys"
            onClick={() => setKeys(true)}
          >
            Change keys
          </button>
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
      <KeysDialog set={keys ? 'reader' : null} onClose={() => setKeys(false)} />
      <Dialog
        open={clearing}
        onClose={() => setClearing(false)}
        title="Clear reading history"
      >
        <p className="mb-6 leading-7 text-muted">
          You will lose your place and the read marks in every manga. This
          can&apos;t be undone, and also counts for your other computers if you
          are logged in. Your library is not affected.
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
    </>
  );
}
