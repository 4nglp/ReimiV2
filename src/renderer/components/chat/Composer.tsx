import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import Avatar from '../profile/Avatar';
import { CloseIcon } from '../ui/icons';
import {
  MOST_WORDS,
  TOGETHER,
  lengthOf,
  suggestNames,
  typedName,
} from '../../lib/chat';

/** From here on it says how many letters are left. */
const SOON = 100;

/** What was typed in each room, until the app is closed */
const drafts = new Map<string, string>();

type Person = { username: string; name: string; picture?: string };

/** Enter sends, with Shift it is a new line. After an @ it takes a name. */
export default function Composer({
  room,
  label,
  me,
  people,
  answering,
  onCancelAnswer,
  onSend,
}: {
  room: string;
  label: string;
  me: string;
  /** Who can be named with an @ */
  people: Person[];
  /** The message that is answered */
  answering: { id: number; name: string; words: string } | null;
  onCancelAnswer: () => void;
  /** Answers with what went wrong, or nothing */
  onSend: (words: string) => Promise<string>;
}) {
  const [words, setWords] = useState(() => drafts.get(room) ?? '');
  const [problem, setProblem] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  /** What is being typed after an @ */
  const [typed, setTyped] = useState<ReturnType<typeof typedName>>(null);
  const [lit, setLit] = useState(0);
  const names =
    typed && people.length ? suggestNames(typed.query, people, me) : [];
  const chosen = Math.min(lit, names.length - 1);
  const left = MOST_WORDS - lengthOf(words);

  useEffect(() => {
    drafts.set(room, words);
  }, [room, words]);
  const answeringId = answering?.id;
  // After the menu it was chosen in has given it back
  useEffect(() => {
    // Beside a video the keys are the player's until one clicks here.
    if (room === TOGETHER && !answeringId) return undefined;
    const timer = setTimeout(() => field.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [room, answeringId]);
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [words]);

  const lookForName = () => {
    const el = field.current;
    if (!el) return;
    const next =
      el.selectionStart === el.selectionEnd
        ? typedName(el.value, el.selectionStart)
        : null;
    if (next?.query !== typed?.query) setLit(0);
    setTyped(next);
  };
  const take = ({ username }: Person) => {
    const el = field.current;
    if (!el || !typed) return;
    const end = typed.from + typed.query.length;
    const rest = words.slice(end);
    const gap = rest.startsWith(' ') ? '' : ' ';
    setWords(`${words.slice(0, typed.from)}${username}${gap}${rest}`);
    setTyped(null);
    const cursor = typed.from + username.length + 1;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursor, cursor);
    });
  };

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!words.trim() || left < 0) return;
    const said = words;
    setWords('');
    setTyped(null);
    setProblem('');
    field.current?.focus();
    const wrong = await onSend(said);
    if (!wrong) return;
    setProblem(wrong);
    // It goes back, unless something else was typed meanwhile.
    setWords((now) => now || said);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (names.length && !e.nativeEvent.isComposing) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) {
        e.preventDefault();
        setLit((chosen + step + names.length) % names.length);
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
        e.preventDefault();
        take(names[chosen]);
        return;
      }
    }
    if (e.key === 'Escape') {
      // It would go back a page.
      e.preventDefault();
      if (names.length) setTyped(null);
      else if (answering) onCancelAnswer();
      else field.current?.blur();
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
    <form data-tour="composer" onSubmit={send} className="relative">
      {names.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label="People"
          className="float absolute bottom-full start-0 z-10 mb-2 w-72 rounded-[14px] p-1.5"
        >
          {names.map((one, i) => (
            // The keys are the field's.
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events
            <li
              key={one.username}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === chosen}
              onPointerMove={() => setLit(i)}
              // The field keeps the focus.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => take(one)}
              className={`flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 ${i === chosen ? 'bg-ink/15' : ''}`}
            >
              <Avatar
                src={one.picture}
                name={one.name}
                className="h-8 w-8 shrink-0 !rounded-md !bg-line [&_bdi]:text-sm"
              />
              <span className="min-w-0">
                <bdi className="block truncate text-[15px] font-medium leading-5">
                  {one.name}
                </bdi>
                <span className="block truncate text-[13px] leading-4 text-muted">
                  @{one.username}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-xl border border-control/70 bg-paper transition-colors duration-150 focus-within:border-spot hover:border-control focus-within:hover:border-spot">
        {answering && (
          <div className="flex items-center gap-1.5 border-b border-line py-1.5 pe-1.5 ps-[18px] text-[13px] leading-5 text-muted">
            <span className="shrink-0">
              Reply to{' '}
              <bdi className="font-medium text-ink">{answering.name}</bdi>
            </span>
            <bdi className="min-w-0 flex-1 truncate">{answering.words}</bdi>
            <button
              type="button"
              aria-label="Don't reply"
              title="Don't reply (Esc)"
              onClick={onCancelAnswer}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-ink hover:text-paper"
            >
              <CloseIcon aria-hidden className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2 p-1.5">
          <textarea
            ref={field}
            rows={1}
            dir="auto"
            aria-label={label}
            placeholder={label}
            value={words}
            aria-autocomplete={people.length ? 'list' : undefined}
            aria-controls={names.length ? listId : undefined}
            aria-activedescendant={
              names.length ? `${listId}-${chosen}` : undefined
            }
            onChange={(e) => {
              setWords(e.target.value);
              setProblem('');
              lookForName();
            }}
            onSelect={lookForName}
            onBlur={() => setTyped(null)}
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
