import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Banner, { Slide } from './Banner';
import { Artwork, findArtwork } from '../../lib/artwork';
import { usePlaces } from '../../lib/continue';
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
  /** Its newest chapter or episode */
  newest?: { to: string; label: string };
};

const isFilled = (value?: string): value is string => !!value;

/** For the open one and the next, whose picture is fetched ahead too */
function useArtwork(ids: (number | null | undefined)[]) {
  const [found, setFound] = useState<Record<number, Artwork>>({});
  const wanted = ids.filter(Boolean).join();
  useEffect(() => {
    let active = true;
    const numbers = wanted ? wanted.split(',').map(Number) : [];
    numbers.forEach(async (id) => {
      const art = await findArtwork(id).catch((error): Artwork => {
        console.error(error);
        return {};
      });
      if (!active) return;
      if (art.fanart) new Image().src = art.fanart;
      setFound((all) => (all[id] ? all : { ...all, [id]: art }));
    });
    return () => {
      active = false;
    };
  }, [wanted]);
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

  const index = Math.max(
    0,
    items.findIndex(({ key }) => key === open),
  );
  const item = items[index];
  const next = items[(index + 1) % items.length];
  const found = useArtwork([item.animeId, next.animeId]);
  const art = item.animeId ? found[item.animeId] : {};

  useEffect(() => {
    if (next.bannerURL) new Image().src = next.bannerURL;
  }, [next.bannerURL]);

  // A manga shows its own art, and its anime's only without it.
  const pictures =
    kind === 'manga'
      ? [item.bannerURL, art?.fanart]
      : [art?.fanart, item.bannerURL];
  const settled = !!art;
  const going = placeOf({
    title: item.title,
    posterURL: item.coverURL,
    path: item.about,
  });
  const goesOn = going && !going.caughtUp ? going : undefined;
  const opening: Opening = { title: item.title, coverURL: item.coverURL };

  return (
    <Banner
      label={heading}
      heading={heading}
      slides={items}
      index={index}
      onOpen={setOpen}
      art={{
        // The other one would show first, and then change.
        pictures: settled || kind === 'manga' ? pictures.filter(isFilled) : [],
        coverURL: item.largeCoverURL,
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
        {item.newest && item.newest.label !== goesOn?.label && (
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
