import Section from './Section';
import Setting from './Setting';
import change from './change';
import { MAX_ZOOM, MIN_ZOOM, SIZE, STEP } from '../reader/TextView';
import { SPACINGS, WIDTHS } from '../reader/options';
import Segmented from '../ui/Segmented';
import { prefs } from '../../lib/store';

const STEP_BUTTON =
  'h-9 w-9 rounded text-lg font-medium transition-colors duration-150 hover:bg-ink/10 disabled:pointer-events-none disabled:opacity-40';

/** How the text of novels looks; the rest is as in the reader */
export default function Novels() {
  const { textZoom, textSpacing, textWidth } = prefs.use();
  // To the next round number, as the keys do
  const zoom = (step: number) =>
    change({
      textZoom: Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Math.round((textZoom + step) * 10) / 10),
      ),
    });
  return (
    <Section id="novels" title="Novels">
      <Setting
        tour="novel-size"
        title="Text size"
        hint="Also with Ctrl and the wheel, or + and −."
      >
        <div
          role="group"
          aria-label="Text size"
          className="flex h-11 shrink-0 items-center rounded-lg bg-surface p-1"
        >
          <button
            type="button"
            aria-label="Smaller"
            disabled={textZoom <= MIN_ZOOM}
            onClick={() => zoom(-STEP)}
            className={STEP_BUTTON}
          >
            −
          </button>
          <output className="w-14 text-center text-sm font-medium tabular-nums">
            {Math.round(textZoom * 100)}%
          </output>
          <button
            type="button"
            aria-label="Larger"
            disabled={textZoom >= MAX_ZOOM}
            onClick={() => zoom(STEP)}
            className={STEP_BUTTON}
          >
            +
          </button>
        </div>
      </Setting>
      <Setting title="Line spacing" hint="The room between two lines.">
        <Segmented
          label="Line spacing"
          value={textSpacing}
          onChange={(value) => change({ textSpacing: value })}
          options={SPACINGS}
        />
      </Setting>
      <Setting
        tour="novel-width"
        title="Width"
        hint="How long a line can get in a large window."
      >
        <Segmented
          label="Width"
          value={textWidth}
          onChange={(value) => change({ textWidth: value })}
          options={WIDTHS}
        />
      </Setting>
      <div className="h-[212px] overflow-hidden px-5 py-4">
        <h3 className="text-sm text-muted">Preview</h3>
        <p
          className="mt-1 text-ink/90"
          style={{ fontSize: SIZE * textZoom, lineHeight: textSpacing }}
        >
          The rain had stopped by the time he reached the gate. Somewhere behind
          the wall a bell rang twice, and he counted the steps he had left
          before anyone would think to look for him.
        </p>
      </div>
    </Section>
  );
}
