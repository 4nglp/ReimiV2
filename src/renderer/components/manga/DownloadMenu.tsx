import { useCallback, useState } from 'react';
import Menu, { MenuItem } from '../ui/Menu';
import type { DownloadState } from '../../lib/downloads';
import { countChapters } from '../../lib/text';

/** What is offered at once, for a trip or a few evenings */
const NEXT = [5, 20];

/** The button over a chapter list: which of them to keep for reading offline */
export default function DownloadMenu({
  paths,
  from,
  read,
  states,
  onDownload,
  onRange,
  onStop,
  onRemove,
}: {
  /** The first chapter first */
  paths: string[];
  /** The one to continue with */
  from?: string;
  read: Set<string>;
  states: Map<string, DownloadState>;
  onDownload: (paths: string[]) => void;
  onRange?: () => void;
  onStop: () => void;
  onRemove: (paths: string[]) => void;
}) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const close = useCallback(() => setAt(null), []);

  const isMissing = (path: string) =>
    !states.has(path) || states.get(path) === 'failed';
  const missing = paths.filter(isMissing);
  const unread = missing.filter((path) => !read.has(path));
  const start = from ? Math.max(0, paths.indexOf(from)) : 0;
  const upcoming = paths
    .slice(start)
    .filter((path) => isMissing(path) && !read.has(path));
  const saved = paths.filter((path) => states.get(path) === 'saved');
  const finished = saved.filter((path) => read.has(path));
  const left = paths.length - missing.length - saved.length;

  const items = [
    ...NEXT.filter((n) => upcoming.length > n).map((n) => ({
      label: `Next ${n} chapters`,
      onSelect: () => onDownload(upcoming.slice(0, n)),
    })),
    unread.length > 0 &&
      unread.length < missing.length && {
        label: 'All unread',
        note: countChapters(unread.length),
        onSelect: () => onDownload(unread),
      },
    missing.length > 0 && {
      label: saved.length ? 'All others' : 'All',
      note: countChapters(missing.length),
      onSelect: () => onDownload(missing),
    },
    missing.length > 0 &&
      onRange && { label: 'Choose a range', onSelect: onRange },
    left > 0 && {
      label: 'Stop downloading',
      separated: true,
      onSelect: onStop,
    },
    finished.length > 0 &&
      finished.length < saved.length && {
        label: 'Remove read ones',
        note: countChapters(finished.length),
        separated: !left,
        onSelect: () => onRemove(finished),
      },
    saved.length > 0 && {
      label: 'Remove all downloads',
      separated: !left && !(finished.length && finished.length < saved.length),
      hold: true,
      onSelect: () => onRemove(saved),
    },
  ].filter(Boolean) as MenuItem[];

  return (
    <>
      <button
        type="button"
        data-menu
        data-tour="download"
        aria-haspopup="menu"
        aria-expanded={!!at}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setAt({ x: box.left, y: box.bottom + 8 });
        }}
        className="btn btn-quiet"
      >
        Download
      </button>
      {at && (
        <Menu
          at={at}
          title="Read offline"
          detail={
            saved.length
              ? `${saved.length} of ${paths.length} downloaded`
              : 'Nothing downloaded yet'
          }
          onClose={close}
          items={items}
        />
      )}
    </>
  );
}
