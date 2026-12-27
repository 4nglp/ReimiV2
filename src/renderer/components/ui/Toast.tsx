import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import createSignal from '../../lib/signal';

const STAYS = 7000;

type Message = {
  id: number;
  text: string;
  /** Usually the way back */
  action?: { label: string; run: () => void };
};

const message = createSignal<Message | null>(null);
let count = 0;

/** Says at the bottom of the screen what was just done */
export function say(text: string, action?: Message['action']) {
  count += 1;
  message.set({ id: count, text, action });
}

export const sayUndo = (text: string, undo: () => void) =>
  say(text, { label: 'Undo', run: undo });

/** For when something else takes its place */
export const hush = () => message.set(null);

/** Mounted once, so a message stays while the page behind it changes */
export default function Toast() {
  const shown = message.use();
  const [held, setHeld] = useState(false);
  // Over the field that one writes in
  const isHigh = useLocation().pathname.startsWith('/chat');

  useEffect(() => setHeld(false), [shown]);
  useEffect(() => {
    if (!shown || held) return undefined;
    const timer = setTimeout(hush, STAYS);
    return () => clearTimeout(timer);
  }, [shown, held]);

  if (!shown) return null;
  const { id, text, action } = shown;
  return (
    <div
      key={id}
      role="status"
      data-toast
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      className={`rise-in float fixed inset-x-0 ${isHigh ? 'bottom-28' : 'bottom-6'} z-50 mx-auto flex h-12 w-fit max-w-[90vw] items-center gap-2 rounded-[14px] ps-4 text-[15px] ${action ? 'pe-1.5' : 'pe-4'}`}
    >
      <bdi className="truncate">{text}</bdi>
      {action && (
        <button
          type="button"
          onClick={() => {
            // First, so that what it does can say something new.
            hush();
            action.run();
          }}
          className="h-9 shrink-0 rounded-lg px-3 font-semibold transition-colors duration-150 hover:bg-ink hover:text-paper"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
