import { useParams } from 'react-router-dom';
import Genres from '../../components/Genres';
import NothingShown from '../../components/NothingShown';
import Rankings from '../../components/Rankings';
import { BannerSkeleton } from '../../components/banner/Banner';
import Featured, { Feature } from '../../components/banner/Featured';
import ContinueReading from '../../components/manga/ContinueReading';
import LatestUpdates from '../../components/manga/LatestUpdates';
import { Message } from '../../components/ui/States';
import { load, useLoad } from '../../lib/load';
import { chapterLabel, safeDecode } from '../../lib/text';
import { mangaSources } from '../../sources/manga';
import { useSections } from '../../sources/shown';
import { MangaEntry } from '../../types';

function toFeature(id: string, entry: MangaEntry): Feature {
  const newest = entry.chapters?.[0];
  return {
    key: entry.path,
    title: entry.title,
    about: `/${id}/manga/${entry.path}`,
    aboutLabel: 'all chapters',
    coverURL: entry.posterUrl,
    largeCoverURL: entry.largeCoverURL,
    bannerURL: entry.bannerURL,
    animeId: entry.animeId,
    description: entry.description,
    facts: [entry.type, entry.status, entry.pubYear, entry.score],
    genres: entry.genres ?? [],
    newest: newest?.path
      ? {
          to: `/${id}/read/${entry.path}/${newest.path}`,
          label: chapterLabel(newest.title),
        }
      : undefined,
    start: async () => {
      const key = `${id}/${safeDecode(entry.path)}`;
      const { chapters } = await load(`details:${key}`, () =>
        mangaSources[id].details(safeDecode(entry.path)),
      );
      const first = chapters.at(-1);
      return first && `/${id}/read/${entry.path}/${first.path}`;
    },
  };
}

function SourceHome({ id }: { id: string }) {
  const source = mangaSources[id];
  const { has, none } = useSections();
  const pinned = useLoad(has('banner') ? `pinned:${id}` : null, source.pinned);

  return (
    <div className="pb-16">
      <div className="px-8 pt-6">
        {pinned.data && pinned.data.length > 0 && (
          <Featured
            heading={`Popular on ${source.name}`}
            items={pinned.data.map((entry) => toFeature(id, entry))}
            kind="manga"
            verb="Read"
          />
        )}
        {/* If this fails the updates below fail too, and say so once. */}
        {has('banner') && !pinned.data && !pinned.error && <BannerSkeleton />}
        {has('continue') && <ContinueReading source={id} />}
        {none && <NothingShown />}
        <Rankings source={id} />
        <Genres source={id}>
          <LatestUpdates source={id} />
        </Genres>
      </div>
    </div>
  );
}

export default function Home() {
  const { s = '' } = useParams();
  if (!mangaSources[s]) {
    return (
      <div className="px-8">
        <Message title="This source isn't available">
          Pick another one from the sidebar.
        </Message>
      </div>
    );
  }
  return <SourceHome key={s} id={s} />;
}
