import { useCallback, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import TitleItem from '../components/profile/TitleItem';
import Row from '../components/ui/Row';
import Segmented from '../components/ui/Segmented';
import { Message } from '../components/ui/States';
import useDetails from '../components/useDetails';
import { useFans } from '../lib/circle';
import { kindOf, useCovers } from '../lib/continue';
import { useLoad } from '../lib/load';
import { usePosters } from '../lib/posters';
import { matches, sourceLabel } from '../lib/search';
import { library } from '../lib/store';
import { FoundTitle, canSearch, findOn } from '../sources/find';
import { SourceKind, useSourceGroups } from '../sources/shown';

/** The source's own page has the rest. */
const MOST = 12;
const KINDS = { Anime: 'anime', Manga: 'manga', Novels: 'novels' } as const;

type Site = { id: string; name: string; kind: SourceKind };

function Titles({
  title,
  all,
  found,
}: {
  title: string;
  /** Where to see all of them */
  all?: string;
  found: FoundTitle[];
}) {
  const { ask, details } = useDetails();
  const posterOf = usePosters();
  const fansOf = useFans();
  return (
    <>
      <Row
        title={title}
        action={
          all &&
          found.length > MOST && (
            <Link to={all} className="btn btn-quiet">
              All {found.length}
            </Link>
          )
        }
      >
        {(all ? found.slice(0, MOST) : found).map((entry) => (
          <TitleItem
            key={entry.to}
            title={entry.title}
            path={entry.to}
            coverURL={posterOf(entry.posterURL, entry.to)}
            note={entry.note}
            fans={fansOf(entry.to, entry.title)}
            onAsk={(e) =>
              ask(e, {
                title: {
                  title: entry.title,
                  path: entry.to,
                  coverURL: entry.posterURL,
                },
              })
            }
          />
        ))}
      </Row>
      {details}
    </>
  );
}

/** What one source has. The others don't wait for it. */
function OnSource({
  site,
  query,
  onCount,
}: {
  site: Site;
  query: string;
  onCount: (id: string, count: number) => void;
}) {
  const { data, error, retry } = useLoad(`found:${site.id}:${query}`, () =>
    findOn(site.id, query).then((found) => {
      onCount(site.id, found.length);
      return found;
    }),
  );
  if (error) {
    return (
      <section aria-label={site.name} className="mb-12">
        <h2 className="mb-2 font-heading text-2xl font-semibold">
          {site.name}
        </h2>
        <p className="flex items-center gap-4 text-muted">
          It didn&apos;t answer.
          <button
            type="button"
            className="font-medium text-ink underline-offset-4 hover:underline"
            onClick={retry}
          >
            Try again
          </button>
        </p>
      </section>
    );
  }
  if (!data) {
    return (
      <Row title={site.name}>
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} aria-hidden>
            <div className="skeleton aspect-[2/3] w-full rounded-lg" />
            <div className="skeleton mt-3 h-4 w-3/4 rounded" />
          </li>
        ))}
      </Row>
    );
  }
  if (!data.length) return null;
  return (
    <Titles
      title={site.name}
      all={`/${site.id}/search?q=${encodeURIComponent(query)}`}
      found={data}
    />
  );
}

function Results({ query, kind }: { query: string; kind: SourceKind | 'All' }) {
  const groups = useSourceGroups();
  const coverOf = useCovers();
  const sites = groups
    .filter((group) => kind === 'All' || group.kind === kind)
    .flatMap((group) =>
      group.sources
        .filter(({ id }) => canSearch(id))
        .map(({ id, name }) => ({
          id,
          name: sourceLabel(name, group.kind),
          kind: group.kind,
        })),
    );
  const mine = library
    .use()
    .filter((item) => matches(item.title, query))
    .filter((item) => kind === 'All' || kindOf(item) === KINDS[kind])
    .map((item) => ({
      to: item.path,
      title: item.title,
      posterURL: coverOf(item),
    }));

  const [counts, setCounts] = useState<Record<string, number>>({});
  const onCount = useCallback(
    (id: string, count: number) =>
      setCounts((all) => ({ ...all, [id]: count })),
    [],
  );
  const without = sites.filter(({ id }) => counts[id] === 0);
  const none = without.length === sites.length && !mine.length;

  return (
    <>
      {mine.length > 0 && <Titles title="In your library" found={mine} />}
      {sites.map((site) => (
        <OnSource key={site.id} site={site} query={query} onCount={onCount} />
      ))}
      {none && (
        <Message title="No results">
          Try a single word from the title, or its Japanese name in English
          letters.
        </Message>
      )}
      {!none && without.length > 0 && (
        <p className="text-muted">
          Nothing on {without.map(({ name }) => name).join(', ')}.
        </p>
      )}
    </>
  );
}

/** One search on every source that is on */
export default function Search() {
  const { search, pathname } = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  const query = params.get('q')?.trim() ?? '';
  const kinds = useSourceGroups().map((group) => group.kind);
  const wanted = params.get('kind') as SourceKind | null;
  const kind = wanted && kinds.includes(wanted) ? wanted : 'All';

  if (!query) {
    return (
      <div className="px-8">
        <Message title="Search everywhere">
          Write a title above, and every source looks for it at once.
        </Message>
      </div>
    );
  }
  return (
    <div className="px-8 pb-16 pt-6">
      <div className="mb-8 flex min-h-11 flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 font-heading text-3xl font-semibold">
          Results for “<bdi>{query}</bdi>”
        </h1>
        {kinds.length > 1 && (
          <Segmented<SourceKind | 'All'>
            label="Show"
            value={kind}
            onChange={(value) => {
              params.set('kind', value);
              navigate(`${pathname}?${params}`, { replace: true });
            }}
            options={(['All', ...kinds] as const).map((value) => ({
              value,
              label: value,
            }))}
          />
        )}
      </div>
      <Results key={`${kind}:${query}`} query={query} kind={kind} />
    </div>
  );
}
