import { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Fans from './Fans';
import Cover from '../ui/Cover';
import DetailsButton from '../ui/DetailsButton';
import { Fan } from '../../lib/circle';

/** A title in a row of a profile; a right click says what it is about */
export default function TitleItem({
  title,
  path,
  coverURL,
  note = '',
  fans = [],
  below = null,
  onAsk,
}: {
  title: string;
  path: string;
  coverURL: string;
  note?: string;
  fans?: Fan[];
  /** Links of its own, under the title */
  below?: ReactNode;
  onAsk: (e: MouseEvent) => void;
}) {
  return (
    <li className="group group/entry relative min-w-0" onContextMenu={onAsk}>
      <Link
        to={path}
        draggable={false}
        className="block rounded-lg"
        title={title}
      >
        <Cover
          src={coverURL}
          title={title}
          className="aspect-[2/3] w-full !rounded-lg [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]"
        />
        {note && (
          <bdi className="mt-3 block truncate text-sm leading-5 text-muted">
            {note}
          </bdi>
        )}
        <bdi
          className={`line-clamp-2 text-[15px] font-medium leading-5 ${note ? 'mt-1' : 'mt-3'}`}
        >
          {title}
        </bdi>
      </Link>
      {below}
      <Fans fans={fans} />
      <DetailsButton title={title} onAsk={onAsk} />
    </li>
  );
}
