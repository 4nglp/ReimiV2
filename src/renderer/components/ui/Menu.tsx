import {
  CSSProperties,
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export type MenuItem = {
  label: string;
  /** Said quietly across from it */
  note?: string;
  /** What it and the ones after it are about */
  heading?: string;
  /** A line above it */
  separated?: boolean;
  /** Has to be held down, for what takes something away */
  hold?: boolean;
  onSelect: () => void;
};

type MenuProps = {
  /** Where it was opened from, in viewport coordinates */
  at: { x: number; y: number };
  /** What it was opened on, and a word about it */
  title?: string;
  detail?: string;
  items: MenuItem[];
  onClose: () => void;
};

/** As long as `.pop[data-closing]` takes */
const CLOSING = 130;
const MARGIN = 8;

/** Long enough to let go again, short enough not to wait for */
const HOLD = 800;

/** Fills up while it is held, and drains when it is let go too soon */
function HoldItem({
  label,
  lit,
  className,
  style,
  onLit,
  onDone,
}: {
  label: string;
  lit: boolean;
  className: string;
  style: CSSProperties;
  onLit: (el: HTMLElement) => void;
  onDone: () => void;
}) {
  const [held, setHeld] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const start = () => {
    clearTimeout(timer.current);
    setHeld(true);
    timer.current = setTimeout(onDone, HOLD);
  };
  const stop = () => {
    clearTimeout(timer.current);
    setHeld(false);
  };
  const isPress = (key: string) => key === 'Enter' || key === ' ';
  const words = (
    <>
      {label}
      <span
        className={`text-sm transition-opacity duration-150 ${lit ? 'opacity-60' : 'opacity-0'}`}
      >
        Hold
      </span>
    </>
  );

  return (
    <button
      type="button"
      role="menuitem"
      aria-label={`${label}, hold to confirm`}
      onMouseMove={(e) => onLit(e.currentTarget)}
      onPointerDown={(e) => e.button === 0 && start()}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onBlur={stop}
      onKeyDown={(e) => {
        if (!isPress(e.key)) return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={(e) => isPress(e.key) && stop()}
      style={style}
      className={className}
    >
      {words}
      {/* The same words in the other colors, uncovered from the left */}
      <span
        aria-hidden
        className="absolute inset-x-0 -inset-y-px flex items-center justify-between gap-8 rounded-lg bg-line px-3 text-ink"
        style={{
          clipPath: `inset(0 ${held ? 0 : 100}% 0 0 round 8px)`,
          transition: held
            ? `clip-path ${HOLD}ms linear`
            : 'clip-path 200ms cubic-bezier(0.23, 1, 0.32, 1)',
        }}
      >
        {words}
      </span>
    </button>
  );
}

type Highlight = {
  index: number;
  top: number;
  height: number;
  /** It glides to the next item, but not from nowhere or for a key press */
  glides: boolean;
};

export default function Menu(props: MenuProps) {
  const { at, onClose } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({
    left: at.x,
    top: at.y,
    origin: '',
  });
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const byKey = useRef(false);

  // What it says stays as it was while it fades, whatever was just changed.
  const [closing, setClosing] = useState<MenuProps | null>(null);
  const { title, detail, items } = closing ?? props;
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const latest = useRef(props);
  latest.current = props;
  const close = useCallback(() => {
    clearTimeout(timer.current);
    const shown = latest.current;
    setClosing((current) => current ?? shown);
    timer.current = setTimeout(() => latest.current.onClose(), CLOSING);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Opened again somewhere else while it was closing
    clearTimeout(timer.current);
    setClosing(null);
    setHighlight(null);
    // offsetWidth, because the entrance transition scales the visual size
    const { offsetWidth: width, offsetHeight: height } = el;
    const above = at.y + height > window.innerHeight - MARGIN;
    const left = Math.max(
      MARGIN,
      Math.min(at.x, window.innerWidth - width - MARGIN),
    );
    setPosition({
      left,
      top: above ? Math.max(MARGIN, at.y - height) : at.y,
      // It grows out of the point it was opened from.
      origin: `${at.x - left}px ${above ? '100%' : '0'}`,
    });
    el.focus();
  }, [at]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (ref.current?.contains(target)) return;
      close();
      if (e.button !== 0) return;
      // The click that closes it does nothing else: it opens no page behind it
      // and not the menu again.
      const swallow = (click: Event) => {
        click.preventDefault();
        click.stopPropagation();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.addEventListener(
        'pointerup',
        () =>
          // After a drag there is no click to wait for.
          setTimeout(() => window.removeEventListener('click', swallow, true)),
        { once: true },
      );
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onClose);
    };
  }, [close, onClose]);

  const move = (index: number, el: HTMLElement) =>
    setHighlight((current) => ({
      index,
      top: el.offsetTop,
      height: el.offsetHeight,
      glides: !!current && !byKey.current,
    }));

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={title}
      tabIndex={-1}
      data-closing={closing ? '' : undefined}
      style={{
        left: position.left,
        top: position.top,
        transformOrigin: position.origin,
      }}
      onMouseLeave={() => {
        setHighlight(null);
        ref.current?.focus();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || e.key === 'Tab') {
          e.preventDefault();
          close();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          byKey.current = true;
          const buttons = Array.from(ref.current!.querySelectorAll('button'));
          const index = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const down = e.key === 'ArrowDown';
          // The first press starts at that end.
          const next = index < 0 && !down ? -1 : index + (down ? 1 : -1);
          const to = (next + buttons.length) % buttons.length;
          buttons[to].focus();
          buttons[to].scrollIntoView({ block: 'nearest' });
          move(to, buttons[to]);
        }
      }}
      className="pop float fixed z-50 max-h-[min(480px,calc(100vh-16px))] min-w-56 max-w-[340px] overflow-y-auto overscroll-contain rounded-[14px] p-1.5 outline-none"
    >
      {title && (
        <div className="menu-row px-3 pb-2.5 pt-2">
          <bdi className="block truncate text-[15px] font-semibold leading-5">
            {title}
          </bdi>
          {detail && (
            <bdi className="mt-0.5 block truncate text-[13px] leading-5 text-muted">
              {detail}
            </bdi>
          )}
        </div>
      )}
      <span
        aria-hidden
        className={`motion-move absolute inset-x-1.5 top-0 rounded-lg bg-ink ${highlight?.glides ? 'transition-[transform,height,opacity] duration-200 ease-out' : 'transition-opacity duration-100'} ${highlight ? '' : 'opacity-0'}`}
        style={{
          height: highlight?.height ?? 0,
          transform: `translateY(${highlight?.top ?? 0}px)`,
        }}
      />
      {items.map(({ label, note, heading, separated, hold, onSelect }, i) => {
        const lit = highlight?.index === i;
        const light = (el: HTMLElement) => {
          byKey.current = false;
          if (lit) return;
          el.focus({ preventScroll: true });
          move(i, el);
        };
        const select = () => {
          close();
          onSelect();
        };
        const style = { '--row': i + 1 } as CSSProperties;
        const className = `menu-row relative flex h-10 w-full items-center justify-between gap-8 whitespace-nowrap rounded-lg px-3 text-[15px] outline-none transition-colors duration-150 ${lit ? 'text-paper' : ''}`;
        return (
          <Fragment key={label}>
            {(separated || (title && i === 0)) && (
              <hr className="mx-3 my-1.5 border-t border-ink/10" />
            )}
            {heading && (
              <p className="px-3 pb-1 pt-1.5 text-[13px] text-muted">
                {heading}
              </p>
            )}
            {hold ? (
              <HoldItem
                label={label}
                lit={lit}
                className={className}
                style={style}
                onLit={light}
                onDone={select}
              />
            ) : (
              <button
                type="button"
                role="menuitem"
                onMouseMove={(e) => light(e.currentTarget)}
                onClick={select}
                style={style}
                className={className}
              >
                {label}
                {note && (
                  <span
                    className={`text-sm tabular-nums transition-colors duration-150 ${lit ? 'text-paper/60' : 'text-muted'}`}
                  >
                    {note}
                  </span>
                )}
              </button>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
