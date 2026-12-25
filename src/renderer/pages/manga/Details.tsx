import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import Chapters from '../../components/manga/Chapters';
import TitlePage, { Fact, TitlePageSkeleton } from '../../components/TitlePage';
import { LoadError, Message } from '../../components/ui/States';
import { readNext } from '../../lib/continue';
import { useLoad } from '../../lib/load';
import { markChapters, syncChapters } from '../../lib/marks';
import { library, progress } from '../../lib/store';
import { chapterLabel } from '../../lib/text';
import { mangaSources } from '../../sources/manga';
import { MangaDetails } from '../../types';

function factsOf(details: MangaDetails): Fact[] {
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

function Loaded({
  details,
  source,
  manga,
}: {
  details: MangaDetails;
  source: string;
  manga: string;
}) {
  const key = `${source}/${manga}`;
  const saved = progress.use()[key];
  const base = `/${source}/read/${encodeURIComponent(manga)}`;
  const path = `/${source}/manga/${manga}`;

  // Covers and names change, so a saved series keeps up with its page.
  useEffect(() => {
    const { title, posterURL } = details;
    const old = (kept?: { title: string; posterURL: string }) =>
      !!kept && (kept.title !== title || kept.posterURL !== posterURL);
    if (!posterURL) return;
    if (old(library.get().find((item) => item.path === path))) {
      library.update((list) =>
        list.map((item) =>
          item.path === path ? { ...item, title, posterURL } : item,
        ),
      );
    }
    if (old(progress.get()[key])) {
      progress.update((all) => ({
        ...all,
        [key]: { ...all[key], title, posterURL },
      }));
    }
  }, [path, key, details]);

  // Chapters that came out since, and gaps from before
  useEffect(() => syncChapters(key, details), [key, details]);

  const first = details.chapters[details.chapters.length - 1];
  const going = saved && readNext(saved);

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
      action={
        (saved || first) && (
          <Link
            to={`${base}/${going ? encodeURIComponent(going.chapterPath) : first.path}`}
            className="btn btn-primary"
          >
            {going ? (
              <span>
                {going.caughtUp ? 'Read again' : 'Continue'}{' '}
                <bdi>{chapterLabel(going.chapterTitle)}</bdi>
              </span>
            ) : (
              'Start reading'
            )}
          </Link>
        )
      }
    >
      <Chapters
        chapters={details.chapters}
        base={base}
        saved={saved}
        novel={mangaSources[source].novel}
        onMark={(chapters, on) => markChapters(key, details, chapters, on)}
      />
    </TitlePage>
  );
}

export default function Details() {
  const { m = '', s = '' } = useParams();
  const source = mangaSources[s];
  const { data, error, retry } = useLoad(
    source ? `details:${s}/${m}` : null,
    () => source.details(m),
  );

  if (!source) {
    return (
      <div className="px-8">
        <Message title="This source is no longer available">
          Look for the same manga on another source from the sidebar.
        </Message>
      </div>
    );
  }
  if (error) {
    return (
      <div className="px-8">
        <LoadError source={source.name} retry={retry} />
      </div>
    );
  }
  if (!data) return <TitlePageSkeleton />;
  return <Loaded key={`${s}/${m}`} details={data} source={s} manga={m} />;
}
