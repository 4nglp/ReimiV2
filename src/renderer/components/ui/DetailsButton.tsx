import { MouseEvent } from 'react';
import { MoreIcon } from './icons';

/** Over a cover, while its `group/entry` is pointed at: what it is about */
export default function DetailsButton({
  title,
  onAsk,
}: {
  title: string;
  onAsk: (e: MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`About ${title}`}
      aria-haspopup="dialog"
      title="Details"
      onClick={onAsk}
      className="absolute end-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 opacity-0 transition-[opacity,color,background-color,transform] duration-150 hover:bg-ink hover:text-paper focus-visible:opacity-100 active:scale-95 group-hover/entry:opacity-100"
    >
      <MoreIcon aria-hidden className="h-5 w-5" />
    </button>
  );
}
