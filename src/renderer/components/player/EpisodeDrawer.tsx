import { KeyboardEvent, useEffect, useRef, useState } from 'react';
import Still from '../anime/Still';
import { BLURRED, HiddenName, ShowPicture } from '../ui/Spoiler';
import { CloseIcon } from '../ui/icons';
import { Ep } from '../../ext/animerco/types';
import { episodeLabel, episodeNumber, safeDecode } from '../../lib/text';
import { useKeyNames } from '../../lib/keys';
import { ahead, spoilerId, useHidden } from '../../lib/spoilers';

/** Shorter lists are quicker to look at than to search */
const SEARCHABLE = 24;

export default function EpisodeDrawer({
  open,
  title,
  eps,
  names,
  current,
  share,
  watched,
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  eps: Ep[];
  /** Known names, by episode number */
  names: Record<string, string>;
  current: string;
  /** How much of the current one was watched, from 0 to 1 */
  share: number;
  watched: string[];
  onSelect: (path: string) => void;
  onClose: () => void;
}) {
  const keyFor = useKeyNames('player');
  const panel = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState('');
  // Hundreds of pictures nobody may ask for
  const [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);

  const wanted = filter.replace(/\D/g, '');
  const done = new Set(watched);
  const isHidden = useHidden();
  const toCome = ahead(
    eps.map(({ path }) => safeDecode(path)),
    done,
    current,
  );
  const rows = eps
    .map((ep) => {
      const label = episodeLabel(ep.title);
      const number = episodeNumber(label);
      return { ...ep, label, number, key: safeDecode(ep.path) };
    })
    .filter(({ number }) => number.startsWith(wanted))
    .sort((a, b) => (wanted ? a.number.length - b.number.length : 0));

  useEffect(() => {
    if (!open) return;
    setFilter('');
    const active = panel.current?.querySelector<HTMLElement>(
      '[aria-current="true"]',
    );
    active?.scrollIntoView({ block: 'center' });
    active?.focus({ preventScroll: true });
  }, [open]);

  // What is typed here is not a shortcut of the player.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !filter) return;
    e.stopPropagation();
    if (e.key === 'Escape') setFilter('');
    else if (e.key === 'Enter' && wanted && rows[0]) onSelect(rows[0].key);
  };

  return (
    <div
      className={`absolute inset-0 z-40 ${open ? '' : 'pointer-events-none'}`}
      onWheel={(e) => e.stopPropagation()}
      // React 18 has no `inert` prop; an unknown attribute passes through.
      {...(open ? {} : { inert: '' })}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close episode list"
        onClick={onClose}
        className={`absolute inset-0 h-full w-full cursor-default bg-black/50 transition-opacity duration-300 ease-drawer ${open ? '' : 'opacity-0'}`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-label="Episodes"
        className={`motion-move absolute inset-y-0 right-0 flex w-[460px] max-w-[90vw] flex-col border-s border-line/70 bg-paper transition-[transform,opacity] duration-300 ease-drawer ${open ? '' : 'translate-x-full opacity-0'}`}
      >
        <div className="flex shrink-0 items-start gap-3 pb-3 pe-3 ps-6 pt-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-7">Episodes</h2>
            <bdi className="block truncate text-sm text-muted">{title}</bdi>
          </div>
          <button
            type="button"
            aria-label="Close"
            title={`Close (${keyFor('list')})`}
            onClick={onClose}
            className="btn btn-icon text-muted hover:text-ink"
          >
            <CloseIcon aria-hidden className="h-[18px] w-[18px]" />
          </button>
        </div>
        {eps.length > SEARCHABLE && (
          <div className="find relative mx-3 mb-2 flex h-11 shrink-0 items-center rounded-lg bg-surface">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Find an episode"
              placeholder="Episode number"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={onKeyDown}
              className="h-full min-w-0 flex-1 bg-transparent px-4 text-[15px] outline-none placeholder:text-muted"
            />
          </div>
        )}
        <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 pb-3 pt-1">
          {opened &&
            rows.map(({ key, label, number, coverURL }) => {
              const active = key === current;
              const finished = done.has(key) && !active;
              const id = spoilerId('', key);
              const hidden = isHidden(id, toCome.has(key));
              return (
                <li
                  key={key}
                  className="[contain-intrinsic-size:auto_97px] [content-visibility:auto]"
                >
                  <button
                    type="button"
                    aria-current={active || undefined}
                    onClick={() => (active ? onClose() : onSelect(key))}
                    className={`flex w-full items-center gap-4 rounded-lg p-2 text-start -outline-offset-2 transition-colors duration-150 ${active ? 'bg-surface' : 'hover:bg-surface'}`}
                  >
                    <span className="group relative block w-36 shrink-0">
                      <Still
                        path={key}
                        src={coverURL}
                        title={label}
                        className={`aspect-video w-full ${finished ? 'opacity-50' : ''} ${hidden ? BLURRED : ''}`}
                      />
                      {hidden && <ShowPicture id={id} label={label} />}
                      {active && (
                        <span
                          aria-hidden
                          className="absolute inset-x-0 bottom-0 h-1 overflow-hidden rounded-b bg-black/60"
                        >
                          <span
                            className="block h-full bg-ink"
                            style={{ width: `${share * 100}%` }}
                          />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`flex items-center gap-2 font-medium ${finished ? 'text-muted' : ''}`}
                      >
                        <bdi>{label}</bdi>
                        {finished && (
                          <span className="text-sm font-normal">Watched</span>
                        )}
                      </span>
                      {hidden && names[number] ? (
                        <HiddenName
                          id={id}
                          label={label}
                          name={names[number]}
                          className="text-sm text-muted"
                        />
                      ) : (
                        <bdi className="line-clamp-2 text-sm text-muted">
                          {active ? 'Watching now' : names[number]}
                        </bdi>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          {rows.length === 0 && (
            <li className="px-3 py-6 text-muted">
              There is no episode {wanted}.
            </li>
          )}
        </ol>
      </div>
    </div>
  );
}
