import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';
import { CheckIcon, PlayIcon } from '../ui/icons';
import { Opening } from '../../types';

type EpisodeCardProps = {
  to: string;
  opening?: Opening;
  title: string;
  posterURL: string;
  /** The episode number, or whatever else goes under the title */
  episode?: string;
  /** Across from it, or under it where a cover leaves no room */
  note?: string;
  /** Marks the one to watch next */
  badge?: string;
  /** For pictures from the episode instead of a cover; opens the player */
  wide?: boolean;
  watched?: boolean;
  /** How much of it was watched, from 0 to 1 */
  share?: number;
};

export default function EpisodeCard({
  to,
  opening,
  title,
  posterURL,
  episode = '',
  note = '',
  badge = '',
  wide = false,
  watched = false,
  share = 0,
}: EpisodeCardProps) {
  return (
    <Link to={to} state={opening} className="group block rounded-md">
      <span className="relative block">
        <Cover
          src={posterURL}
          title={title}
          className={`${wide ? 'aspect-video' : 'aspect-[2/3]'} w-full [&>img]:group-hover:scale-105 ${watched ? 'opacity-50' : ''}`}
        />
        {wide && (
          <span
            aria-hidden
            className="absolute bottom-3 start-3 flex h-10 w-10 items-center justify-center rounded-full bg-ink text-paper opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <PlayIcon className="h-5 w-5" />
          </span>
        )}
        {badge && (
          <span className="absolute start-2 top-2 rounded bg-ink px-2 py-0.5 text-[13px] font-semibold text-paper">
            {badge}
          </span>
        )}
        {share > 0 && (
          <span
            aria-hidden
            className="absolute inset-x-0 bottom-0 block h-1 overflow-hidden rounded-b bg-black/60"
          >
            <span
              className="block h-full bg-ink"
              style={{ width: `${share * 100}%` }}
            />
          </span>
        )}
      </span>
      <h3
        className={`mt-2.5 flex items-start gap-2 font-medium leading-6 transition-colors duration-200 group-hover:text-ink ${watched ? 'text-muted' : 'text-ink/80'}`}
      >
        <bdi className="line-clamp-2">{title}</bdi>
        {watched && (
          <CheckIcon
            role="img"
            aria-label="Watched"
            className="mt-1 h-4 w-4 shrink-0"
          />
        )}
      </h3>
      {(episode || note) && (
        <p
          className={`mt-0.5 flex text-sm text-muted ${wide ? 'justify-between gap-3' : 'flex-col'}`}
        >
          <bdi className="line-clamp-2">{episode}</bdi>
          <span className="shrink-0 tabular-nums">{note}</span>
        </p>
      )}
    </Link>
  );
}
