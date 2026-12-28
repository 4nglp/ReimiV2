import { useState } from 'react';
import { HeartFilledIcon, HeartIcon } from './ui/icons';
import { isFavorite, setFavorite } from '../lib/favorites';
import { SeriesItem, favorites } from '../lib/store';

/** Makes a title a favorite, or no longer one */
export default function HeartButton({
  item,
  paths,
}: {
  item: SeriesItem & { anilistURL?: string };
  /** All the pages that show it */
  paths: string[];
}) {
  const on = isFavorite(favorites.use(), paths);
  // Only one that was just given beats, not those the page opens with.
  const [given, setGiven] = useState(false);
  const label = on ? 'Remove from favorites' : 'Add to favorites';
  const Icon = on ? HeartFilledIcon : HeartIcon;
  return (
    <button
      type="button"
      data-tour="heart"
      aria-label="Favorite"
      aria-pressed={on}
      title={label}
      onClick={() => {
        setGiven(!on);
        setFavorite(item, !on, paths);
      }}
      className="btn btn-quiet btn-icon"
    >
      <Icon
        key={String(on)}
        aria-hidden
        className={`h-[22px] w-[22px] ${on && given ? 'beat' : ''}`}
      />
    </button>
  );
}
