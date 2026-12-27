import { MouseEvent } from 'react';
import { AnimeCard } from './anime/AnimeGrid';
import { EntryCard } from './manga/EntryCard';
import Row from './ui/Row';
import useDetails from './useDetails';
import { useFans } from '../lib/circle';
import { useLoad } from '../lib/load';
import { Ranking } from '../lib/rankedAnime';
import {
  AnimeResult,
  AnimeSource,
  getRanking,
  isAnimeSource,
} from '../sources/anime';
import { mangaSources } from '../sources/manga';
import { useSections } from '../sources/shown';
import { MangaEntry } from '../types';

const titles: Record<Ranking, string> = {
  trending: 'Trending now',
  popular: 'Popular of all time',
};

const PLACEHOLDERS = 8;

function RankingRow({ source, ranking }: { source: string; ranking: Ranking }) {
  const anime = isAnimeSource(source);
  const { data, error } = useLoad<(AnimeResult | MangaEntry)[]>(
    `${ranking}:${source}`,
    () =>
      anime
        ? getRanking(source as AnimeSource, ranking)
        : mangaSources[source][ranking]!(),
  );
  const { ask, details } = useDetails();
  const fansOf = useFans();
  // It is an extra: if the site can't be reached, the newest below say so.
  if (error || data?.length === 0) return null;

  const cardOf = (item: AnimeResult | MangaEntry) => {
    if ('to' in item) {
      return (
        <li key={item.to}>
          <AnimeCard
            anime={item}
            fans={fansOf(item.to, item.title)}
            onAsk={(e: MouseEvent) =>
              ask(e, {
                title: {
                  title: item.title,
                  path: item.to,
                  coverURL: item.posterURL,
                },
              })
            }
          />
        </li>
      );
    }
    return (
      <li key={item.path}>
        <EntryCard
          entry={item}
          source={source}
          fans={fansOf(`/${source}/manga/${item.path}`, item.title)}
          onAsk={(e) => ask(e, { source, entry: item })}
        />
      </li>
    );
  };

  return (
    <>
      <Row title={titles[ranking]}>
        {data
          ? data.map(cardOf)
          : Array.from({ length: PLACEHOLDERS }, (_, i) => (
              <li key={i} aria-hidden>
                <div className="skeleton aspect-[2/3] w-full !rounded-lg" />
                <div className="skeleton mt-3 h-4 w-1/2" />
                <div className="skeleton mt-2.5 h-4 w-5/6" />
              </li>
            ))}
      </Row>
      {details}
    </>
  );
}

/** What is read or watched the most, now and ever, as far as the site has it */
export default function Rankings({ source }: { source: string }) {
  const { has } = useSections();
  return (['trending', 'popular'] as const)
    .filter(
      (ranking) =>
        has(ranking) &&
        (isAnimeSource(source) || !!mangaSources[source][ranking]),
    )
    .map((ranking) => (
      <RankingRow key={ranking} source={source} ranking={ranking} />
    ));
}
