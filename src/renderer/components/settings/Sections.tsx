import { useEffect, useRef, useState } from 'react';
import { useNavigationType, useSearchParams } from 'react-router-dom';

export type SectionLink = {
  id: string;
  name: string;
  /** Said quietly across from it */
  note?: string;
};

/** A section counts once its top is this far from that of the window. */
const REACHED = 160;

/** All sections beside them: the one in sight is lit, and a click goes there */
export default function Sections({ links }: { links: SectionLink[] }) {
  const nav = useRef<HTMLElement>(null);
  const [active, setActive] = useState(links[0].id);
  /** Chosen here, so it stays lit until one scrolls oneself */
  const chosen = useRef(false);
  const isBack = useNavigationType() === 'POP';
  const [query] = useSearchParams();
  const to = query.get('to');

  useEffect(() => {
    // Going back, the page is where it was left.
    const section = !isBack && to && document.getElementById(to);
    if (!section) return;
    section.scrollIntoView();
    chosen.current = true;
    setActive(section.id);
  }, [to, isBack]);

  useEffect(() => {
    const scroller = nav.current!.closest('main')!;
    const see = () => {
      if (chosen.current) return;
      const all = [...scroller.querySelectorAll<HTMLElement>('[data-section]')];
      const reached = all.filter(
        (one) => one.getBoundingClientRect().top <= REACHED,
      );
      // The last one may be too short to get up there.
      const isEnd =
        scroller.scrollTop > 0 &&
        scroller.scrollTop + scroller.clientHeight >=
          scroller.scrollHeight - 40;
      const last = isEnd ? all[all.length - 1] : reached[reached.length - 1];
      setActive((last ?? all[0]).id);
    };
    const release = () => {
      chosen.current = false;
    };
    see();
    scroller.addEventListener('scroll', see, { passive: true });
    scroller.addEventListener('wheel', release, { passive: true });
    scroller.addEventListener('pointerdown', release);
    window.addEventListener('keydown', release);
    return () => {
      scroller.removeEventListener('scroll', see);
      scroller.removeEventListener('wheel', release);
      scroller.removeEventListener('pointerdown', release);
      window.removeEventListener('keydown', release);
    };
  }, []);

  return (
    <nav
      ref={nav}
      data-tour="settings-sections"
      aria-label="Sections"
      className="mb-8 lg:sticky lg:top-4 lg:mb-0 lg:self-start"
    >
      <ul className="-ms-3 flex flex-wrap gap-1 lg:flex-col">
        {links.map(({ id, name, note }) => (
          <li key={id}>
            <button
              type="button"
              aria-current={active === id ? 'true' : undefined}
              onClick={(e) => {
                const calm = window.matchMedia(
                  '(prefers-reduced-motion: reduce)',
                ).matches;
                chosen.current = true;
                setActive(id);
                document.getElementById(id)?.scrollIntoView({
                  // With the keyboard it is there at once.
                  behavior: e.detail && !calm ? 'smooth' : 'auto',
                });
              }}
              className={`flex h-10 w-full items-center justify-between gap-3 rounded-lg px-3 text-[15px] transition-colors duration-150 ${active === id ? 'bg-surface font-medium text-ink' : 'text-muted hover:text-ink'}`}
            >
              {name}
              {note && (
                <span className="rounded bg-ink px-1.5 py-0.5 text-xs font-medium leading-4 text-paper">
                  {note}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
