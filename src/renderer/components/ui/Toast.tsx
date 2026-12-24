import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const STAYS = 7000;

type Message = { text: string; undo: () => void; id: number };

/** Says what was just done, with a way back; `toast` goes anywhere */
export default function useUndo() {
  const [message, setMessage] = useState<Message | null>(null);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!message || held) return undefined;
    const timer = setTimeout(() => setMessage(null), STAYS);
    return () => clearTimeout(timer);
  }, [message, held]);

  const say = useCallback((text: string, undo: () => void) => {
    setHeld(false);
    setMessage({ text, undo, id: Date.now() });
  }, []);

  const toast =
    message &&
    createPortal(
      <div
        key={message.id}
        role="status"
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={() => setHeld(false)}
        className="rise-in fixed inset-x-0 bottom-6 z-50 mx-auto flex h-12 w-fit items-center gap-2 rounded-lg border border-line bg-surface pe-1.5 ps-4 text-[15px] shadow-[0_16px_40px_rgb(0_0_0/0.6)]"
      >
        {message.text}
        <button
          type="button"
          onClick={() => {
            message.undo();
            setMessage(null);
          }}
          className="h-9 rounded-md px-3 font-semibold transition-colors duration-150 hover:bg-line"
        >
          Undo
        </button>
      </div>,
      document.body,
    );
  return { say, toast };
}
