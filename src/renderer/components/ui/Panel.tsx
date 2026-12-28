import {
  ReactNode,
  RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import showPage from '../guide/showPage';

/* The settings panel, in the player and the reader */

export const ROW =
  'flex h-11 w-full items-center gap-3 rounded-lg px-3 text-start text-[15px] transition-colors duration-150 hover:bg-ink/10';

const WIDTH = 372;

export type Corner = { x: number; y: number };

/** Where a panel opens from its button, which has `data-settings` */
export function cornerOf(
  container: RefObject<HTMLElement>,
  below = false,
): Corner | null {
  const box = container.current
    ?.querySelector('[data-settings]')
    ?.getBoundingClientRect();
  return box
    ? { x: box.right - WIDTH, y: below ? box.bottom + 8 : box.top - 12 }
    : null;
}

export type Shortcut = {
  what: string;
  /** Either set of keys does it */
  keys: string[][];
};

/** Of a page behind a row: its name, and back to the others */
export function PanelHead({
  name,
  onBack,
}: {
  name: string;
  onBack: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onBack}
      className={`${ROW} mb-1 font-semibold`}
    >
      {name}
      <span className="ms-auto text-sm font-normal text-muted">Back</span>
    </button>
  );
}

function Shortcuts({
  groups,
  hint,
  onBack,
}: {
  groups: Shortcut[][];
  hint: string;
  onBack: () => void;
}) {
  return (
    <section aria-label="Shortcuts">
      <PanelHead name="Shortcuts" onBack={onBack} />
      {groups.map((group) => (
        <dl
          key={group[0].what}
          className="border-t border-ink/10 px-3 py-2 text-[15px]"
        >
          {group.map(({ what, keys }) => (
            <div
              key={what}
              className="flex h-10 items-center justify-between gap-4"
            >
              <dt>{what}</dt>
              <dd className="flex shrink-0 gap-3">
                {keys.map((set) => (
                  <span key={set.join()} className="flex gap-1">
                    {set.map((key) => (
                      <kbd
                        key={key}
                        className="flex h-7 min-w-7 items-center justify-center rounded-md border border-b-2 border-ink/20 bg-line px-1.5 font-sans text-[13px] font-medium"
                      >
                        {key}
                      </kbd>
                    ))}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      ))}
      <p className="border-t border-ink/10 px-3 pb-1.5 pt-3 text-sm text-muted">
        {hint}
      </p>
    </section>
  );
}

/** One of a few values, side by side under its name */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <section aria-label={label} className="mb-2 px-1 pt-1">
      <h2 className="mb-2 px-2 text-sm text-muted">{label}</h2>
      <div className="flex rounded-lg bg-black/50 p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
            className={`h-9 min-w-0 flex-1 rounded-md text-sm tabular-nums transition-colors ${option.value === value ? 'bg-ink font-medium text-paper' : 'hover:bg-ink/10'}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Opens from its button, or with a right click anywhere */
export default function Panel({
  at,
  shortcuts,
  hint = '',
  view = '',
  onClose,
  children,
}: {
  at: Corner;
  /** On a page of their own, behind the last row */
  shortcuts?: Shortcut[][];
  /** Said under the shortcuts */
  hint?: string;
  /** Which page it shows, as each has its own height */
  view?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const [helping, setHelping] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, origin: '' });

  useLayoutEffect(() => {
    // offsetWidth, because the entrance transition scales the visual size
    const { offsetWidth: width, offsetHeight: height } = ref.current!;
    const above = at.y + height > window.innerHeight - 12;
    const left = Math.max(12, Math.min(at.x, window.innerWidth - width - 12));
    setPosition({
      left,
      top: above ? Math.max(12, at.y - height) : at.y,
      origin: `${at.x - left}px ${above ? '100%' : '0'}`,
    });
    ref.current!.focus();
  }, [at, helping, view]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (!ref.current?.contains(target) && !target.closest('[data-settings]'))
        onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Settings"
      tabIndex={-1}
      style={{
        width: WIDTH,
        left: position.left,
        top: position.top,
        transformOrigin: position.origin,
      }}
      onWheel={(e) => e.stopPropagation()}
      className="pop float fixed z-50 max-h-[calc(100vh-24px)] overflow-y-auto overscroll-contain rounded-2xl p-2 outline-none"
    >
      {helping && shortcuts ? (
        <Shortcuts
          groups={shortcuts}
          hint={hint}
          onBack={() => setHelping(false)}
        />
      ) : (
        <>
          {children}
          {shortcuts && (
            <div className="-mx-2 mt-2 border-t border-ink/10 px-2 pt-2">
              <button
                type="button"
                onClick={() => setHelping(true)}
                className={ROW}
              >
                Shortcuts
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  showPage(pathname);
                }}
                className={ROW}
              >
                Show me around
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
