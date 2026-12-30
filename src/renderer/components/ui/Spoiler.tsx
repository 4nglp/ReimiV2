import { KeyboardEvent, MouseEvent } from 'react';
import { reveal } from '../../lib/spoilers';

/** For a picture that is hidden */
export const BLURRED = '[&_img]:scale-125 [&_img]:blur-xl';

/*
 * They lie inside of links and buttons, which open the episode or chapter, so
 * they can't be buttons themselves and keep what is pressed on them.
 */
const revealProps = (id: string, what: string) => {
  const show = (e: MouseEvent | KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    reveal(id);
  };
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': `Show ${what}`,
    title: 'Show it',
    onClick: show,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') show(e);
    },
  };
};

/** A name that is too blurred to be read, until it is clicked */
export function HiddenName({
  id,
  label,
  name,
  className = '',
}: {
  id: string;
  /** "Episode 5" */
  label: string;
  name: string;
  className?: string;
}) {
  return (
    <span
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...revealProps(id, `the name of ${label}`)}
      className={`cursor-pointer select-none rounded transition-opacity duration-150 hover:opacity-70 ${className}`}
    >
      {/* Other letters, as a blur can be made out */}
      <span aria-hidden className="blur-[5px]">
        {name.replace(/[^\s]/g, 'n')}
      </span>
    </span>
  );
}

/** Over a hidden picture, while its `group` is pointed at */
export function ShowPicture({ id, label }: { id: string; label: string }) {
  return (
    <span
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...revealProps(id, `the picture of ${label}`)}
      className="absolute bottom-2 end-2 flex h-8 cursor-pointer items-center rounded-lg bg-black/70 px-3 text-sm font-medium opacity-0 transition-[opacity,color,background-color] duration-150 hover:bg-ink hover:text-paper focus-visible:opacity-100 group-hover:opacity-100"
    >
      Show
    </span>
  );
}
