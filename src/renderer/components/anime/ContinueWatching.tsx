import { MouseEvent, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EpisodeCard from './EpisodeCard';
import Menu from '../ui/Menu';
import { ChaptersIcon, MoreIcon, RemoveIcon } from '../ui/icons';
import { hideWatching, inProgress, watching } from '../../lib/store';
import { sharp } from '../../lib/pictures';
import { episodeOf, playTime, upNext, watchPath } from '../../lib/watching';

const MAX_ITEMS = 8;

const isMovie = (key: string) => key.startsWith('movies/');

/** Anime left in the middle, or with an episode after the last one watched */
export default function ContinueWatching() {
  const navigate = useNavigate();
  const items = inProgress(watching.use()).slice(0, MAX_ITEMS);
  const [menu, setMenu] = useState<{
    key: string;
    at: { x: number; y: number };
  } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  if (items.length === 0) return null;

  const openMenu = (e: MouseEvent, key: string) => {
    e.preventDefault();
    const box = (e.target as HTMLElement)
      .closest('[data-menu]')
      ?.getBoundingClientRect();
    setMenu({
      key,
      at: box
        ? { x: box.left, y: box.bottom + 4 }
        : { x: e.clientX, y: e.clientY },
    });
  };

  return (
    <section className="mb-12">
      <h2 className="mb-4 font-heading text-2xl font-semibold">
        Continue watching
      </h2>
      <ul className="grid grid-cols-3 gap-x-6 gap-y-8 xl:grid-cols-4">
        {items.map(([key, item]) => {
          const next = upNext(item);
          return (
            <li
              key={key}
              className="group/item relative"
              onContextMenu={(e) => openMenu(e, key)}
            >
              <EpisodeCard
                to={watchPath(key, next.path)}
                opening={{
                  title: item.title,
                  coverURL: item.coverURL,
                  pictureURL: sharp(item.posterURL),
                }}
                title={item.title}
                posterURL={sharp(item.posterURL)}
                episode={isMovie(key) ? 'Movie' : episodeOf(next.path)}
                note={
                  next.duration
                    ? `${playTime(next.time)} / ${playTime(next.duration)}`
                    : ''
                }
                share={next.duration ? next.time / next.duration : 0}
                wide
              />
              <button
                type="button"
                data-menu
                aria-label={`More for ${item.title}`}
                aria-haspopup="menu"
                onClick={(e) => openMenu(e, key)}
                className={`absolute end-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-ink transition-opacity hover:bg-black focus-visible:opacity-100 group-hover/item:opacity-100 ${menu?.key === key ? '' : 'opacity-0'}`}
              >
                <MoreIcon aria-hidden className="h-5 w-5" />
              </button>
            </li>
          );
        })}
      </ul>
      {menu && (
        <Menu
          at={menu.at}
          onClose={closeMenu}
          items={[
            {
              label: isMovie(menu.key) ? 'About this movie' : 'All episodes',
              icon: ChaptersIcon,
              onSelect: () => navigate(`/animerco/${menu.key}`),
            },
            {
              label: 'Remove from list',
              icon: RemoveIcon,
              onSelect: () => hideWatching(menu.key),
            },
          ]}
        />
      )}
    </section>
  );
}
