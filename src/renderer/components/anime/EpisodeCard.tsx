import { Link } from 'react-router-dom';
import Still from './Still';
import { FansHere } from '../profile/Fans';
import Cover from '../ui/Cover';
import { BLURRED, HiddenName, ShowPicture } from '../ui/Spoiler';
import { Fan } from '../../lib/circle';
import { usePosters } from '../../lib/posters';
import { safeDecode } from '../../lib/text';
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
  /** Those one follows who are on it */
  fans?: Fan[];
  /** Set when it would give something away, to what it is shown again by */
  hidden?: string | false;
  /** `episode` is the name it has, and not its number */
  named?: boolean;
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
  fans = [],
  hidden = false,
  named = false,
}: EpisodeCardProps) {
  const posterOf = usePosters();
  const shape = `${wide ? 'aspect-video' : 'aspect-[2/3]'} w-full ${hidden ? BLURRED : '[&_img]:group-hover:scale-105'} ${watched ? 'opacity-50' : ''}`;

  return (
    <Link to={to} state={opening} className="group block rounded-md">
      <span className="relative block">
        {wide ? (
          <Still
            path={safeDecode(to.split('/').pop() ?? '')}
            src={posterURL}
            title={title}
            className={shape}
          />
        ) : (
          <Cover
            src={posterOf(posterURL, to)}
            title={title}
            className={shape}
          />
        )}
        {badge && (
          <span className="absolute start-2 top-2 rounded bg-ink px-2 py-0.5 text-[13px] font-semibold text-paper">
            {badge}
          </span>
        )}
        <FansHere fans={fans} className="absolute end-2 top-2" />
        {hidden && <ShowPicture id={hidden} label={title} />}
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
          <span className="ms-auto shrink-0 text-sm font-normal">Watched</span>
        )}
      </h3>
      {(episode || note) && (
        <p
          className={`mt-0.5 flex text-sm text-muted ${wide ? 'justify-between gap-3' : 'flex-col'}`}
        >
          {hidden && named && episode ? (
            <HiddenName
              id={hidden}
              label={title}
              name={episode}
              className="line-clamp-2"
            />
          ) : (
            <bdi className="line-clamp-2">{episode}</bdi>
          )}
          <span className="shrink-0 tabular-nums">{note}</span>
        </p>
      )}
    </Link>
  );
}
