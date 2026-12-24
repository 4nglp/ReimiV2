import { EntryGrid, EntryGridSkeleton } from './EntryCard';
import Pagination from '../ui/Pagination';
import { LoadError, Message, Outdated } from '../ui/States';
import usePages from '../../lib/pages';
import { mangaSources } from '../../sources/manga';

const PLACEHOLDERS = 18;

/** Mount with a `key` per source */
export default function LatestUpdates({ source }: { source: string }) {
  const {
    section,
    page,
    last,
    shown,
    waiting,
    error,
    outdated,
    retry,
    turnTo,
  } = usePages(`latest:${source}`, mangaSources[source].latest);

  return (
    <section ref={section} className="scroll-mt-16 px-8 pt-2">
      <h2 className="mb-4 font-heading text-2xl font-semibold">
        Latest updates
      </h2>
      {outdated && (
        <Outdated source={mangaSources[source].name} retry={retry} />
      )}
      {error && <LoadError source={mangaSources[source].name} retry={retry} />}
      {!error && !shown && <EntryGridSkeleton count={PLACEHOLDERS} />}
      {!error && shown && (
        <div
          aria-busy={waiting}
          className={`transition-opacity duration-200 ${waiting ? 'pointer-events-none opacity-40' : ''}`}
        >
          {shown.entries.length === 0 ? (
            <Message title="No more updates">
              The source has nothing on this page. Go back to an earlier one.
            </Message>
          ) : (
            <EntryGrid
              key={shown.page}
              entries={shown.entries}
              source={source}
              animate={shown.animate}
            />
          )}
        </div>
      )}
      {(shown || page > 1) && (
        <Pagination page={page} last={last} onChange={turnTo} />
      )}
    </section>
  );
}
