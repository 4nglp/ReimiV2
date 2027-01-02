import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import Chapters from '../../components/manga/Chapters';
import { useMoveFrom } from '../../components/MoveDialog';
import TitlePage, { Fact, TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError, Message } from '../../components/ui/States';
import { catchUpManga } from '../../lib/catchUp';
import { touring } from '../../lib/guide';
import { usePartFans } from '../../lib/circle';
import { readNext } from '../../lib/continue';
import { inOrder, upNextIn } from '../../lib/downloads';
import { useLoad } from '../../lib/load';
import { markChapters, syncChapters } from '../../lib/marks';
import { online } from '../../lib/online';
import { downloads, progress } from '../../lib/store';
import { chapterLabel } from '../../lib/text';
import { mangaSources } from '../../sources/manga';
import { MangaDetails } from '../../types';

export function factsOf(details: MangaDetails): Fact[] {
  const { author, artist, status, pubYear } = details;
  const { type, score, totalChapters } = details;
  return [
    { label: 'AniList score', value: score },
    { label: 'Type', value: type },
    { label: 'Author', value: author },
    { label: 'Artist', value: artist === author ? '' : artist },
    { label: 'Status', value: status },
    { label: 'Published', value: pubYear },
    { label: 'Total chapters', value: totalChapters },
  ];
}

function ChaptersSkeleton() {
  return (
    <section aria-label="Loading chapters" className="min-w-0">
      <h2 className="mb-5 flex min-h-11 items-center text-2xl font-bold">
        Loading chapters
      </h2>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="border-b border-line py-5">
          <div className="skeleton h-4 w-1/3" />
        </div>
      ))}
    </section>
  );
}

function Loaded({
  details,
  source,
  manga,
  loading,
}: {
  details: MangaDetails;
  /** Its chapters are still on their way. */
  loading: boolean;
  source: string;
  manga: string;
}) {
  const key = `${source}/${manga}`;
  const saved = progress.use()[key];
  const base = `/${source}/read/${encodeURIComponent(manga)}`;
  const path = `/${source}/manga/${manga}`;
  const fansAt = usePartFans(path, details.title, details.altTitle);

  // Another cover or name, chapters that came out since
  useEffect(() => {
    if (loading) return;
    syncChapters(key, details);
    if (!touring.get()) catchUpManga(key, details);
  }, [key, details, loading]);

  const first = loading
    ? undefined
    : details.chapters[details.chapters.length - 1];
  const going = saved && readNext(saved);

  // Without a connection it goes on with what is downloaded.
  const isOnline = online.use();
  const kept = downloads.use()[key];
  const here = !isOnline && kept && (upNextIn(kept, saved) ?? inOrder(kept)[0]);
  let verb = 'Continue';
  if (going?.caughtUp) verb = 'Read again';
  if (here && here.path !== going?.chapterPath) verb = 'Read';

  return (
    <TitlePage
      item={{
        title: details.title,
        posterURL: details.posterURL,
        path,
      }}
      bannerURL={details.bannerURL}
      altTitle={details.altTitle}
      facts={factsOf(details)}
      tags={details.genres}
      description={details.description}
      anilistURL={details.anilistURL}
      action={
        (here || saved || first) && (
          <Link
            to={`${base}/${here || going ? encodeURIComponent(here ? here.path : going!.chapterPath) : first!.path}`}
            data-tour="start"
            className="btn btn-primary"
          >
            {here || going ? (
              <span>
                {verb}{' '}
                <bdi>
                  {chapterLabel(here ? here.title : going!.chapterTitle)}
                </bdi>
              </span>
            ) : (
              'Start reading'
            )}
          </Link>
        )
      }
    >
      {loading ? (
        <ChaptersSkeleton />
      ) : (
        <Chapters
          id={key}
          details={details}
          base={base}
          saved={saved}
          novel={mangaSources[source].novel}
          fansAt={fansAt}
          onMark={(chapters, on) => markChapters(key, details, chapters, on)}
        />
      )}
    </TitlePage>
  );
}

export default function Details() {
  const { m = '', s = '' } = useParams();
  const source = mangaSources[s];
  const move = useMoveFrom(`/${s}/manga/${m}`);
  const { data, error, retry, refresh } = useLoad(
    source ? `details:${s}/${m}` : null,
    () => source.details(m),
  );
  // The names of its chapters, where they come after the list
  useEffect(() => {
    const named = source?.named;
    return named?.subscribe(() => {
      if (named.get()?.path === m) refresh();
    });
  }, [source, m, refresh]);

  // Thousands of chapters take a while; the rest needn't wait for them.
  const about = useLoad(source?.about && !data ? `about:${s}/${m}` : null, () =>
    source.about!(m),
  );

  if (!source) {
    return (
      <div className="px-8">
        <Message
          title="This source is no longer available"
          action={
            move && (
              <button type="button" className="btn btn-primary" onClick={move}>
                Move to another source
              </button>
            )
          }
        >
          {move
            ? 'What you read and where you stopped can come along to another one.'
            : 'Look for the same manga on another source from the sidebar.'}
        </Message>
      </div>
    );
  }
  if (error) {
    return (
      <div className="px-8">
        <LoadError source={source.name} retry={retry} move={move} />
      </div>
    );
  }
  const shown = data ?? about.data;
  if (!shown) return <TitlePageSkeleton />;
  return (
    <Loaded
      key={`${s}/${m}`}
      details={shown}
      source={s}
      manga={m}
      loading={!data}
    />
  );
}
