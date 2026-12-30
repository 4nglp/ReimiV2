import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Banner, { Slide } from './Banner';
import { Artwork, findArtwork, widePictures } from '../../lib/artwork';
import { usePlaces } from '../../lib/continue';
import { preload } from '../../lib/pictures';
import { usePosters } from '../../lib/posters';
import { say } from '../ui/Toast';
import { Opening } from '../../types';

export type Feature = Slide & {
  /** The site's own wide picture, or AniList's */
  bannerURL?: string;
  largeCoverURL?: string;
  /** Its anime, by its number on MyAnimeList, for artwork and a logo */
  animeId?: number | null;
  description?: string;
  facts: (string | undefined)[];
  genres: string[];
  /** Its newest chapter or episode, for who has everything before it */
  newest?: { to: string; label: string };
  /** Finds where it begins */
  start?: () => Promise<string | undefined>;
};

const isFilled = (value?: string): value is string => !!value;

/** For the open one and the next, whose picture is fetched ahead too */
function useArtwork(items: Feature[], kind: 'manga' | 'anime') {
  const [found, setFound] = useState<
    Record<number, { logo?: string; pictures: string[] }>
  >({});
  const wanted = items
    .map(({ animeId }) => animeId)
    .filter(Boolean)
    .join();
  useEffect(() => {
    let active = true;
    const numbers = wanted ? wanted.split(',').map(Number) : [];
    numbers.forEach(async (id) => {
      const art = await findArtwork(id).catch((error): Artwork => {
        console.error(error);
        return {};
      });
      const banner = items.find(({ animeId }) => animeId === id)?.bannerURL;
      // A manga shows its own art, and its anime's only without it.
      const pictures =
        kind === 'manga'
          ? [banner, art.fanart].filter(isFilled)
          : await widePictures(art, banner);
      if (!active) return;
      if (pictures[0]) preload(pictures[0]);
      setFound((all) =>
        all[id] ? all : { ...all, [id]: { logo: art.logo, pictures } },
      );
    });
    return () => {
      active = false;
    };
    // The numbers identify them; the items may be new objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, kind]);
  return found;
}

/** The series a site puts forward, one after another by itself */
export default function Featured({
  heading,
  items,
  kind,
  verb,
}: {
  heading: string;
  items: Feature[];
  kind: 'manga' | 'anime';
  /** The verb before the newest chapter or episode */
  verb: string;
}) {
  const [open, setOpen] = useState('');
  const [rolling, setRolling] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const placeOf = usePlaces();
  const posterOf = usePosters();

  const index = Math.max(
    0,
    items.findIndex(({ key }) => key === open),
  );
  const item = items[index];
  const next = items[(index + 1) % items.length];
  const found = useArtwork([item, next], kind);
  const own = { logo: undefined, pictures: [item.bannerURL].filter(isFilled) };
  const art = item.animeId ? found[item.animeId] : own;

  useEffect(() => {
    if (next.bannerURL) preload(next.bannerURL);
  }, [next.bannerURL]);

  const settled = !!art;
  const going = placeOf({
    title: item.title,
    posterURL: item.coverURL,
    path: item.about,
  });
  const goesOn = going && !going.caughtUp ? going : undefined;
  const opening: Opening = {
    title: item.title,
    coverURL: item.coverURL,
    series: item.about,
  };

  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const start = async () => {
    if (starting) return;
    setStarting(true);
    // The banner would move on in the meantime.
    setOpen(item.key);
    setRolling(false);
    try {
      const to = await item.start?.();
      if (to) navigate(to, { state: opening });
      else say('Nothing of it is out yet');
    } catch (error) {
      console.error(error);
      say(`${item.title} can’t be opened right now`);
    } finally {
      setStarting(false);
    }
  };

  return (
    <Banner
      label={heading}
      heading={heading}
      slides={items.map((slide) => ({
        ...slide,
        coverURL: posterOf(slide.coverURL, slide.about),
      }))}
      index={index}
      onOpen={setOpen}
      art={{
        // Of an anime another one would show first, and then change.
        pictures: art?.pictures ?? (kind === 'manga' ? own.pictures : []),
        coverURL: posterOf(item.largeCoverURL, item.about),
        logo: art?.logo,
        description: item.description,
        facts: item.facts.filter(isFilled),
        genres: item.genres,
      }}
      settled={settled}
      rolling={rolling}
      onRolling={setRolling}
    >
      <div className="flex flex-wrap items-center gap-3">
        {goesOn ? (
          <Link
            to={goesOn.to}
            state={goesOn.opening}
            className="btn btn-primary min-w-44"
          >
            <span>
              Continue <bdi>{goesOn.label}</bdi>
            </span>
          </Link>
        ) : (
          <Link to={item.about} className="btn btn-primary min-w-44">
            View {item.aboutLabel}
          </Link>
        )}
        {!going && item.start && (
          <button
            type="button"
            aria-busy={starting}
            onClick={start}
            className="btn bg-ink/15 backdrop-blur-md hover:bg-ink/25"
          >
            {verb === 'Read' ? 'Start reading' : 'Start watching'}
          </button>
        )}
        {/* To anyone else it would give the ending away. */}
        {going?.caughtUp &&
          item.newest &&
          item.newest.label !== going.label && (
            <Link
              to={item.newest.to}
              state={opening}
              className="btn bg-ink/15 backdrop-blur-md hover:bg-ink/25"
            >
              <span>
                {verb} <bdi>{item.newest.label}</bdi>
              </span>
            </Link>
          )}
      </div>
    </Banner>
  );
}
