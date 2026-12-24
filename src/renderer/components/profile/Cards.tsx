import { MouseEvent } from 'react';
import Cover from '../ui/Cover';
import { Going, Person, Title } from '../../lib/profile';

const picture =
  'aspect-[2/3] w-full !rounded-lg [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]';

export function TitleCard({
  title,
  going,
  onOpen,
}: {
  title: Title;
  /** How far it is, for the ones being watched or read */
  going?: Going;
  onOpen: (e: MouseEvent, title: Title) => void;
}) {
  const share = going?.total ? Math.min(1, going.progress / going.total) : 0;
  const unit = title.type === 'ANIME' ? 'Episode' : 'Chapter';
  return (
    <li className="group min-w-0">
      <button
        type="button"
        aria-haspopup="menu"
        onClick={(e) => onOpen(e, title)}
        onContextMenu={(e) => onOpen(e, title)}
        className="block w-full rounded-lg text-start"
      >
        <span className="relative block">
          <Cover src={title.coverURL} title={title.name} className={picture} />
          {share > 0 && (
            <span
              aria-hidden
              className="absolute inset-x-2.5 bottom-2.5 h-1 overflow-hidden rounded-full bg-black/60"
            >
              <span
                className="block h-full rounded-full bg-ink"
                style={{ width: `${share * 100}%` }}
              />
            </span>
          )}
        </span>
        <bdi className="mt-3 line-clamp-2 text-[15px] font-medium leading-5">
          {title.name}
        </bdi>
        <span className="mt-1 block truncate text-sm tabular-nums text-muted">
          {going
            ? `${unit} ${going.progress}${going.total ? ` / ${going.total}` : ''}`
            : title.note}
        </span>
      </button>
    </li>
  );
}

export function PersonCard({ person }: { person: Person }) {
  return (
    <li className="group min-w-0">
      <a
        href={person.url}
        target="_blank"
        rel="noreferrer"
        title={`${person.name} on AniList`}
        draggable={false}
        className="block rounded-lg"
      >
        <Cover
          src={person.pictureURL}
          title={person.name}
          className={picture}
        />
        <bdi className="mt-3 line-clamp-2 text-[15px] font-medium leading-5">
          {person.name}
        </bdi>
      </a>
    </li>
  );
}
