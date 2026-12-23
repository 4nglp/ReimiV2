import { ReactNode, useState } from 'react';
import { useNavigationType } from 'react-router-dom';
import About from './About';
import Cover from './ui/Cover';
import { AddIcon, CheckIcon } from './ui/icons';
import { fallbackOf } from '../lib/pictures';
import { SeriesItem, library } from '../lib/store';

/** Keeps a removed series' categories in case it is added straight back. */
let lastRemoved: SeriesItem | undefined;

function LibraryButton({
  item,
  primary,
}: {
  item: SeriesItem;
  primary: boolean;
}) {
  const added = library.use().some((entry) => entry.path === item.path);

  const toggle = () =>
    library.update((list) => {
      if (added) {
        lastRemoved = list.find((entry) => entry.path === item.path);
        return list.filter((entry) => entry.path !== item.path);
      }
      return [...list, lastRemoved?.path === item.path ? lastRemoved : item];
    });

  return (
    <button
      type="button"
      aria-pressed={added}
      title={added ? 'Remove from library' : undefined}
      onClick={toggle}
      className={`btn ${primary && !added ? 'btn-primary' : 'btn-quiet'} min-w-44`}
    >
      <span aria-hidden className="swap">
        <AddIcon data-off={added} />
        <CheckIcon data-off={!added} />
      </span>
      {added ? 'In library' : 'Add to library'}
    </button>
  );
}

export type Fact = { label: string; value?: string };

type TitlePageProps = {
  item: SeriesItem;
  bannerURL?: string;
  altTitle?: string;
  /** Shown under the title; the ones without a value are left out */
  facts: Fact[];
  tags: string[];
  description: string;
  /** The main thing to do here, before the library button */
  action?: ReactNode;
  children: ReactNode;
};

/** Wide artwork across the top, or the cover blurred when there is none */
function Banner({ src: wanted, poster }: { src?: string; poster: string }) {
  const [missing, setMissing] = useState(false);
  const src = (missing && fallbackOf(wanted || poster)) || wanted;
  const [loaded, setLoaded] = useState(false);
  return (
    <div
      aria-hidden
      className="relative h-60 overflow-hidden bg-surface xl:h-[304px]"
    >
      {(src || poster) && (
        <img
          src={src || poster}
          alt=""
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setMissing(true)}
          className={`h-full w-full object-cover transition-opacity duration-500 ease-out ${wanted ? '' : 'scale-125 blur-2xl'} ${loaded ? '' : 'opacity-0'}`}
        />
      )}
      {/* Only as deep as the top bar, which has to stay readable */}
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/80 to-transparent" />
    </div>
  );
}

/** The page of one series: its cover, facts and whatever it lists below */
export default function TitlePage({
  item,
  bannerURL,
  altTitle,
  facts,
  tags,
  description,
  action,
  children,
}: TitlePageProps) {
  // Going back should feel like the page never left.
  const enter = useNavigationType() === 'POP' ? '' : 'rise-in';

  return (
    <div className="-mt-16 pb-20">
      <Banner src={bannerURL} poster={item.posterURL} />
      <div className="mx-auto max-w-[1240px] px-8">
        <header className="flex gap-8">
          <div className={`relative -mt-24 shrink-0 xl:-mt-32 ${enter}`}>
            <Cover
              src={item.posterURL}
              title={item.title}
              eager
              className="h-[285px] w-[190px] !rounded-lg ring-4 ring-paper xl:h-[360px] xl:w-60"
            />
          </div>
          <div
            className={`min-w-0 flex-1 pt-6 ${enter}`}
            style={{ animationDelay: '60ms' }}
          >
            <h1
              className={`line-clamp-3 font-bold leading-[1.1] tracking-[-0.02em] [overflow-wrap:anywhere] ${item.title.length > 36 ? 'text-3xl' : 'text-4xl xl:text-5xl'}`}
            >
              <bdi>{item.title}</bdi>
            </h1>
            {altTitle && (
              <p className="mt-2 truncate text-lg text-muted">
                <bdi>{altTitle}</bdi>
              </p>
            )}
            <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
              {facts.map(
                ({ label, value }) =>
                  value && (
                    <div key={label} className="min-w-0">
                      <dt className="text-sm text-muted">{label}</dt>
                      <dd className="font-semibold">
                        <bdi>{value}</bdi>
                      </dd>
                    </div>
                  ),
              )}
            </dl>
            <div className="mt-6 flex flex-wrap gap-3">
              {action}
              <LibraryButton item={item} primary={!action} />
            </div>
          </div>
        </header>

        <div className="mt-10 grid items-start gap-x-14 gap-y-10 xl:mt-12 xl:grid-cols-[minmax(0,1fr)_300px]">
          {/* Stays beside a long list; on its own it scrolls if it must. */}
          <div className="min-w-0 xl:sticky xl:top-4 xl:order-2 xl:max-h-[calc(100vh-96px)] xl:overflow-y-auto xl:overscroll-contain">
            <About description={description} tags={tags} />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export function TitlePageSkeleton() {
  return (
    <div aria-hidden className="-mt-16">
      <div className="h-60 bg-surface xl:h-[304px]" />
      <div className="mx-auto max-w-[1240px] px-8">
        <div className="flex gap-8">
          <div className="relative -mt-24 h-[285px] w-[190px] shrink-0 rounded-lg bg-line ring-4 ring-paper xl:-mt-32 xl:h-[360px] xl:w-60" />
          <div className="flex-1 pt-6">
            <div className="skeleton h-11 w-1/2" />
            <div className="skeleton mt-8 h-9 w-1/3" />
            <div className="skeleton mt-6 h-11 w-72" />
          </div>
        </div>
        <div className="mt-10 grid gap-x-14 gap-y-10 xl:mt-12 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-3 xl:order-2">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="skeleton h-4 last:w-2/3" />
            ))}
          </div>
          <div>
            <div className="skeleton mb-6 h-8 w-40" />
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="border-b border-line py-5">
                <div className="skeleton h-4 w-1/3" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
