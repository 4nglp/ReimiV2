import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { say } from './ui/Toast';
import { useLoad } from '../lib/load';
import { partName, sequelOf } from '../lib/leftOff';
import { searchTermOf } from '../lib/profile';
import { getRelated } from '../lib/related';
import { findRelated } from '../sources/findRelated';
import { nameOfSource } from '../sources/find';

/** What an anime goes on with: the season after it, or a film */
export default function useSequel(
  /** Of the anime on AniList; without it nothing is looked up */
  id: number | undefined,
  source: string,
) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const { data } = useLoad(id ? `relations:${id}` : null, async () => ({
    work: await getRelated(id!),
  }));
  const sequel = (data?.work && sequelOf(data.work)) || null;

  /** `replace` is for the player, which one doesn't go back to */
  const open = async (replace = false) => {
    if (!sequel || busy) return;
    const name = nameOfSource(source);
    setBusy(true);
    try {
      const { to } = await findRelated(source, sequel);
      if (to) navigate(to, { replace });
      else {
        say(`${name} doesn’t have ${sequel.english || sequel.romaji}`, {
          label: 'Search everywhere',
          run: () =>
            navigate(
              `/search?q=${encodeURIComponent(searchTermOf(sequel.romaji))}`,
            ),
        });
      }
    } catch (error) {
      console.error(error);
      say(`${name} can’t be reached right now`);
    } finally {
      setBusy(false);
    }
  };
  return { sequel, name: sequel ? partName(sequel) : '', busy, open };
}
