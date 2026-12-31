import { ACROSS, BAR_PLACES, UPRIGHT } from './options';
import { Choice } from '../ui/Panel';
import { isUpright, placeOf } from '../../lib/readerBar';
import { prefs } from '../../lib/store';

/** Where the progress bar is, in the panels of both readers */
export default function BarChoices() {
  const settings = prefs.use();
  const at = placeOf(settings);
  return (
    <>
      <Choice
        label="Progress bar"
        value={at}
        onChange={(barAt) => prefs.update((all) => ({ ...all, barAt }))}
        options={BAR_PLACES}
      />
      {at !== 'hidden' &&
        (isUpright(at) ? (
          <Choice
            label="It fills"
            value={settings.barDown}
            onChange={(barDown) => prefs.update((all) => ({ ...all, barDown }))}
            options={UPRIGHT}
          />
        ) : (
          <Choice
            label="It fills"
            value={settings.barAcross}
            onChange={(barAcross) =>
              prefs.update((all) => ({ ...all, barAcross }))
            }
            options={ACROSS}
          />
        ))}
    </>
  );
}
