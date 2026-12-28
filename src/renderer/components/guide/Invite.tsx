import { useLocation } from 'react-router-dom';
import { welcomeTour } from './tours';
import { pageKind, startTour, touring } from '../../lib/guide';
import { invited } from '../../lib/store';
import { welcome } from '../../lib/welcome';

/** Once, after the first launch: a card one can leave where it is */
export default function Invite() {
  const { pathname } = useLocation();
  const isOn = invited.use();
  const covered = !!welcome.use();
  const playing = !!touring.use();
  const kind = pageKind(pathname);
  if (!isOn || covered || playing) return null;
  if (['reader', 'player', 'none'].includes(kind)) return null;
  return (
    <section
      aria-label="Guide"
      className="float rise-in fixed bottom-4 end-4 z-40 w-[340px] rounded-[14px] p-5"
    >
      <h2 className="font-semibold leading-6">
        One minute to see where everything is
      </h2>
      <p className="mt-1.5 text-[15px] leading-6 text-ink/75">
        Press ? at any time if you would rather do it later.
      </p>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          className="btn btn-primary h-10 flex-1"
          onClick={() => startTour('welcome', welcomeTour)}
        >
          Show me
        </button>
        <button
          type="button"
          className="btn h-10 flex-1 bg-ink/10 hover:bg-ink/20"
          onClick={() => invited.set(false)}
        >
          Later
        </button>
      </div>
    </section>
  );
}
