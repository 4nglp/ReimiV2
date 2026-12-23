import { useParams } from 'react-router-dom';
import ContinueReading from '../../components/manga/ContinueReading';
import LatestUpdates from '../../components/manga/LatestUpdates';
import Shelf, { Book, ShelfSkeleton } from '../../components/Shelf';
import { Message } from '../../components/ui/States';
import { useLoad } from '../../lib/load';
import { chapterLabel } from '../../lib/text';
import { mangaSources } from '../../sources/manga';
import { MangaEntry } from '../../types';

function toBook(id: string, entry: MangaEntry): Book {
  const newest = entry.chapters?.[0];
  return {
    to: `/${id}/manga/${entry.path}`,
    title: entry.title,
    posterURL: entry.posterUrl,
    byline: entry.author,
    description: entry.description,
    newest: newest?.path
      ? {
          to: `/${id}/read/${entry.path}/${newest.path}`,
          label: chapterLabel(newest.title),
        }
      : undefined,
  };
}

function SourceHome({ id }: { id: string }) {
  const source = mangaSources[id];
  const pinned = useLoad(`pinned:${id}`, source.pinned);

  return (
    <div className="pb-16">
      <div className="px-8 pt-4">
        {pinned.data && pinned.data.length > 0 && (
          <Shelf
            heading={`Popular on ${source.name}`}
            books={pinned.data.map((entry) => toBook(id, entry))}
            open="View chapters"
            verb="Read"
          />
        )}
        {/* If this fails the updates below fail too, and say so once. */}
        {!pinned.data && !pinned.error && <ShelfSkeleton />}
        <ContinueReading source={id} />
      </div>
      <LatestUpdates source={id} />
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
