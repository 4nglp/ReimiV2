import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { MOST_WORDS, lengthOf } from '../../lib/chat';

/** From here on it says how many letters are left. */
const SOON = 100;

/** What was typed in each room, until the app is closed */
const drafts = new Map<string, string>();

/** Enter sends, with Shift it is a new line. */
export default function Composer({
  room,
  label,
  onSend,
}: {
  room: string;
  label: string;
  /** Answers with what went wrong, or nothing */
  onSend: (words: string) => Promise<string>;
}) {
  const [words, setWords] = useState(() => drafts.get(room) ?? '');
  const [problem, setProblem] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const left = MOST_WORDS - lengthOf(words);

  useEffect(() => {
    drafts.set(room, words);
  }, [room, words]);
  useEffect(() => field.current?.focus(), []);
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [words]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!words.trim() || left < 0) return;
    const said = words;
    setWords('');
    setProblem('');
    field.current?.focus();
    const wrong = await onSend(said);
    if (!wrong) return;
    setProblem(wrong);
    // It goes back, unless something else was typed meanwhile.
    setWords((now) => now || said);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      // It would go back a page.
      e.preventDefault();
      field.current?.blur();
    } else if (
      e.key === 'Enter' &&
      !e.shiftKey &&
      // Chosen from what the keyboard suggests
      !e.nativeEvent.isComposing
    ) {
      e.preventDefault();
      send();
    }
  };

  return (
    <form data-tour="composer" onSubmit={send}>
      <div className="flex items-end gap-2 rounded-xl border border-control/70 bg-paper p-1.5 transition-colors duration-150 focus-within:border-spot hover:border-control focus-within:hover:border-spot">
        <textarea
          ref={field}
          rows={1}
          dir="auto"
          aria-label={label}
          placeholder={label}
          value={words}
          onChange={(e) => {
            setWords(e.target.value);
            setProblem('');
          }}
          onKeyDown={onKeyDown}
          className="max-h-40 min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-[15px] leading-6 outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={!words.trim() || left < 0}
          className="btn btn-primary h-10"
        >
          Send
        </button>
      </div>
      <div className="flex min-h-7 items-center justify-between gap-4 px-1 pt-1.5 text-[13px] text-muted">
        <p role="status" className={problem ? 'text-ink' : ''}>
          {problem}
        </p>
        {left <= SOON && (
          <span className={`tabular-nums ${left < 0 ? 'text-ink' : ''}`}>
            {left < 0 ? `${-left} too many` : `${left} left`}
          </span>
        )}
      </div>
    </form>
  );
}
