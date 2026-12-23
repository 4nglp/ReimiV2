import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';

type EpisodeCardProps = {
  to: string;
  title: string;
  posterURL: string;
  /** The episode number, or whatever else goes under the title */
  episode?: string;
  /** For pictures from the episode instead of a cover */
  wide?: boolean;
};

export default function EpisodeCard({
  to,
  title,
  posterURL,
  episode = '',
  wide = false,
}: EpisodeCardProps) {
  return (
    <Link to={to} className="group block rounded-md">
      <Cover
        src={posterURL}
        title={title}
        className={`${wide ? 'aspect-video' : 'aspect-[2/3]'} w-full`}
      />
      <h3 className="mt-2.5 font-medium leading-6 underline-offset-4 group-hover:underline">
        <bdi className="line-clamp-2">{title}</bdi>
      </h3>
      {episode && <p className="mt-0.5 text-sm text-muted">{episode}</p>}
    </Link>
  );
}
