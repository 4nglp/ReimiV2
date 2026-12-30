import { ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import TitleItem from '../components/profile/TitleItem';
import Segmented from '../components/ui/Segmented';
import { Message } from '../components/ui/States';
import useDetails from '../components/useDetails';
import { useFans } from '../lib/circle';
import { kindOf, useCovers } from '../lib/continue';
import { load, peek } from '../lib/load';
import { usePosters } from '../lib/posters';
import { Same, closest, together } from '../lib/sameTitle';
import { matches, sourceLabel } from '../lib/search';
import { library } from '../lib/store';
import { FoundTitle, canSearch, findOn, nameOfSource } from '../sources/find';
import { SourceKind, useSourceGroups } from '../sources/shown';

/** The first rows; the rest is a click away */
const MOST = 18;
const KINDS = { Anime: 'anime', Manga: 'manga', Novels: 'novels' } as const;

type Site = { id: string; name: string; kind: SourceKind };
type Answer = { found?: FoundTitle[]; failed?: boolean };

const keyOf = (site: Site, query: string) => `found:${site.id}:${query}`;

/** Asks every source at once; none of them waits for another. */
function useAnswers(sites: Site[], query: string) {
  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    // Coming back, what was found is there already.
    Object.fromEntries(
      sites.map((site) => [site.id, { found: peek(keyOf(site, query)) }]),
    ),
  );
  const active = useRef(true);
  const ask = (site: Site) => {
    const answer = (value: Answer) =>
      active.current && setAnswers((all) => ({ ...all, [site.id]: value }));
    answer({ found: peek(keyOf(site, query)) });
    load(keyOf(site, query), () => findOn(site.id, query)).then(
      (found) => answer({ found }),
      (error) => {
        console.error(error);
        answer({ failed: true });
      },
    );
  };
  const ids = sites.map(({ id }) => id).join();
  useEffect(() => {
    active.current = true;
    sites.forEach(ask);
    return () => {
      active.current = false;
    };
    // The page is another one for every query and kind.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  return { answers, ask };
}

type Shown = Same<FoundTitle>;

/** Covers of one kind, each with the sources that have it */
function Titles({
  title,
  found,
  looking = false,
  children = null,
}: {
  title: string;
  found: Shown[];
  /** Some haven't answered yet */
  looking?: boolean;
  children?: ReactNode;
}) {
  const { ask, details } = useDetails();
  const posterOf = usePosters();
  const fansOf = useFans();
  const [all, setAll] = useState(false);
  const shown = all ? found : found.slice(0, MOST);
  return (
    <section aria-label={title} className="mb-14">
      <div className="mb-5 flex min-h-11 items-center justify-between gap-4">
        <h2 className="font-heading text-2xl font-semibold">{title}</h2>
        {found.length > MOST && (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll(!all)}
            className="btn btn-quiet"
          >
            {all ? 'Show less' : `Show all ${found.length}`}
          </button>
        )}
      </div>
      <ul className="covers">
        {shown.map(({ title: name, on }) => {
          const [first] = on;
          return (
            <TitleItem
              key={first.to}
              title={name}
              path={first.to}
              coverURL={posterOf(first.posterURL, first.to)}
              note={first.note}
              fans={fansOf(first.to, name)}
              below={
                <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                  {on.map(({ to }) => (
                    <Link
                      key={to}
                      to={to}
                      className="rounded-sm text-muted underline decoration-control underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
                    >
                      {nameOfSource(to.split('/')[1])}
                    </Link>
                  ))}
                </span>
              }
              onAsk={(e) =>
                ask(e, {
                  title: {
                    title: name,
                    path: first.to,
                    coverURL: first.posterURL,
                  },
                })
              }
            />
          );
        })}
        {looking &&
          !found.length &&
          Array.from({ length: 6 }, (_, i) => (
            <li key={i} aria-hidden>
              <div className="skeleton aspect-[2/3] w-full rounded-lg" />
              <div className="skeleton mt-3 h-4 w-3/4 rounded" />
            </li>
          ))}
      </ul>
      {children}
      {details}
    </section>
  );
}

const names = (sites: Site[]) => sites.map(({ name }) => name).join(', ');

function Results({ query, kind }: { query: string; kind: SourceKind | 'All' }) {
  const groups = useSourceGroups()
    .filter((group) => kind === 'All' || group.kind === kind)
    .map((group) => ({
      kind: group.kind,
      sites: group.sources
        .filter(({ id }) => canSearch(id))
        .map(({ id, name }) => ({
          id,
          name: sourceLabel(name, group.kind),
          kind: group.kind,
        })),
    }));
  const sites = groups.flatMap((group) => group.sites);
  const { answers, ask } = useAnswers(sites, query);
  const coverOf = useCovers();
  const mine = library
    .use()
    .filter((item) => matches(item.title, query))
    .filter((item) => kind === 'All' || kindOf(item) === KINDS[kind])
    .map((item) => ({
      title: item.title,
      on: [
        { to: item.path, title: item.title, posterURL: coverOf(item) },
      ] as FoundTitle[],
    }));

  const isFound = ({ id }: Site) => !!answers[id]?.found?.length;
  const without = sites.filter(({ id }) => answers[id]?.found?.length === 0);
  const none = without.length === sites.length && !mine.length;

  return (
    <>
      {mine.length > 0 && <Titles title="In your library" found={mine} />}
      {groups.map((group) => {
        const failed = group.sites.filter(({ id }) => answers[id]?.failed);
        const waiting = group.sites.filter(
          ({ id }) => !answers[id]?.found && !answers[id]?.failed,
        );
        if (!group.sites.some(isFound) && !failed.length && !waiting.length) {
          return null;
        }
        return (
          <Titles
            key={group.kind}
            title={group.kind}
            found={closest(
              together(group.sites.map(({ id }) => answers[id]?.found ?? [])),
              query,
            )}
            looking={waiting.length > 0}
          >
            {waiting.length > 0 && (
              <p role="status" className="mt-6 text-muted">
                Still looking on {names(waiting)}.
              </p>
            )}
            {failed.length > 0 && (
              <p className="mt-6 flex items-center gap-4 text-muted">
                {names(failed)} didn&apos;t answer.
                <button
                  type="button"
                  className="font-medium text-ink underline-offset-4 hover:underline"
                  onClick={() => failed.forEach(ask)}
                >
                  Try again
                </button>
              </p>
            )}
          </Titles>
        );
      })}
      {none && (
        <Message title="No results">
          Try a single word from the title, or its Japanese name in English
          letters.
        </Message>
      )}
      {!none && without.length > 0 && (
        <p className="text-muted">Nothing on {names(without)}.</p>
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
