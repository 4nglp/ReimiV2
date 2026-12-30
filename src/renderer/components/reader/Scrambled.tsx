import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { findChapterOn } from '../../sources/elsewhere';
import { mangaSources } from '../../sources/manga';
import { say } from '../ui/Toast';

/** The other source of novels, and the only one that has them as text */
const OTHER = 'kolnovel';

/** Over a chapter whose words are in the wrong order, with where it isn't so */
export default function Scrambled({
  source,
  names,
  number,
}: {
  source: string;
  names: string[];
  number?: string;
}) {
  const navigate = useNavigate();
  const [looking, setLooking] = useState(false);
  const other = mangaSources[OTHER].name;
  const open = async () => {
    if (looking) return;
    setLooking(true);
    try {
      const place = await findChapterOn(OTHER, names, number);
      if (place) {
        if (!place.found) say(`${other} doesn’t have this chapter`);
        navigate(place.to, { replace: place.found });
        return;
      }
      say(`${other} doesn’t have this novel`);
    } catch (error) {
      console.error(error);
      say(`${other} can’t be reached right now`);
    }
    setLooking(false);
  };
  return (
    <aside
      dir="ltr"
      className="mx-auto mb-12 flex max-w-xl items-center gap-5 rounded-xl bg-surface px-5 py-4 font-sans text-[15px] leading-6"
    >
      <p className="flex-1 text-muted">
        <span className="block font-medium text-ink">
          The words here are out of order
        </span>
        {mangaSources[source].name} has this chapter like that on its own site.
      </p>
      {source !== OTHER && names.length > 0 && (
        <button
          type="button"
          aria-busy={looking}
          onClick={open}
          className="btn btn-primary"
        >
          {looking ? 'Looking' : `Read it on ${other}`}
        </button>
      )}
    </aside>
  );
}
