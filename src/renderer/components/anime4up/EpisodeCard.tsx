import { Link } from 'react-router-dom';
import Cover from '../ui/Cover';

type EpisodeCardProps = {
  to: string;
  title: string;
  posterURL: string;
  /** The episode number, when the card opens an episode */
  episode?: string;
};

export default function EpisodeCard({
  to,
  title,
  posterURL,
  episode = '',
}: EpisodeCardProps) {
  return (
    <Link to={to} className="group block rounded-md">
      <Cover src={posterURL} title={title} className="aspect-[2/3] w-full" />
      <h3 className="mt-2.5 font-medium leading-6 underline-offset-4 group-hover:underline">
        <bdi className="line-clamp-2">{title}</bdi>
      </h3>
      {episode && <p className="mt-0.5 text-sm text-muted">{episode}</p>}
    </Link>
  );
}
