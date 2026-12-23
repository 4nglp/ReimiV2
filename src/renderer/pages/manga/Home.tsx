import { useParams } from 'react-router-dom';
import ContinueReading from '../../components/manga/ContinueReading';
import LatestUpdates from '../../components/manga/LatestUpdates';
import Shelf, { ShelfSkeleton } from '../../components/manga/Shelf';
import { Message } from '../../components/ui/States';
import { useLoad } from '../../lib/load';
import { mangaSources } from '../../sources/manga';

function SourceHome({ id }: { id: string }) {
  const source = mangaSources[id];
  const pinned = useLoad(`pinned:${id}`, source.pinned);

  return (
    <div className="pb-16">
      <div className="px-8 pt-4">
        {pinned.data && pinned.data.length > 0 && (
          <Shelf id={id} name={source.name} entries={pinned.data} />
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
