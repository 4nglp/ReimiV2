import { useState } from 'react';
import { Link } from 'react-router-dom';
import Position from './Position';
import Banner from '../banner/Banner';
import { HiddenName } from '../ui/Spoiler';
import { MoreIcon } from '../ui/icons';
import useDetails from '../useDetails';
import { Going, useGoing } from '../../lib/continue';
import { online, opensOffline } from '../../lib/online';
import { useScene } from '../../lib/scenes';
import { spoilerId, useHidden } from '../../lib/spoilers';

const MAX_ITEMS = 8;

function actionOf({ kind, position, caughtUp }: Going) {
  if (caughtUp) return kind === 'manga' ? 'Read again' : 'Watch again';
  const verb = kind === 'manga' ? 'reading' : 'watching';
  return `${position ? 'Continue' : 'Start'} ${verb}`;
}

/**
 * Everything left in the middle, manga and anime, the last thing opened first.
 * It never moves on by itself: this is where you left off.
 */
export default function Continue() {
  const isOnline = online.use();
  const items = useGoing()
    .filter(({ to }) => isOnline || opensOffline(to))
    .slice(0, MAX_ITEMS);
  const [open, setOpen] = useState('');
  const { ask, details } = useDetails();

  const isHidden = useHidden();

  const index = Math.max(
    0,
    items.findIndex(({ key }) => key === open),
  );
  const item = items[index];
  const { scene, settled } = useScene(item, items[index + 1]);
  if (!item) return null;

  const id = spoilerId(item.key, item.path);
  // The one that comes next, before it was opened
  const hidden = isHidden(id, !item.position && !item.caughtUp);

  return (
    <>
      <Banner
        label="Continue"
        slides={items.map(({ key, kind, title, about, coverURL }) => ({
          key,
          title,
          about,
          aboutLabel: kind === 'manga' ? 'all chapters' : 'all episodes',
          coverURL,
        }))}
        index={index}
        onOpen={setOpen}
        // Its own cover, but larger; not over one that was chosen
        art={
          scene && !item.wide && item.coverURL !== item.opening.coverURL
            ? { ...scene, coverURL: item.coverURL }
            : scene
        }
        settled={settled}
        onMenu={(e, i) => ask(e, { going: items[i] })}
      >
        <div className="max-w-[460px]">
          <p className="mb-2 truncate font-medium">
            <bdi>{item.label}</bdi>
            {item.name && (
              <>
                {' - '}
                {hidden ? (
                  <HiddenName id={id} label={item.label} name={item.name} />
                ) : (
                  <bdi>{item.name}</bdi>
                )}
              </>
            )}
          </p>
          <Position item={item} />
        </div>
        <div className="mt-5 flex items-center gap-3">
          <Link
            to={item.to}
            state={item.opening}
            data-tour="continue"
            className="btn btn-primary min-w-52"
          >
            {actionOf(item)}
          </Link>
          <button
            type="button"
            aria-label={`About ${item.title}`}
            aria-haspopup="dialog"
            title="Details"
            onClick={(e) => ask(e, { going: item })}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink/15 transition-[color,background-color,transform] duration-150 hover:bg-ink hover:text-paper active:scale-95"
          >
            <MoreIcon aria-hidden className="h-6 w-6" />
          </button>
        </div>
      </Banner>
      {details}
    </>
  );
}
