import { normalize, similarity } from './anilist';
import { load } from './load';
import { Related, WithRelated, Work, getRelated } from './related';
import { leftOff } from './store';

/*
 * The chapter an anime ends at. Only MangaUpdates knows: people write it there
 * as text, such as "Vol 8, Chap 63 (S1) / Vol 16, Chap 137 (S2)". Nothing is
 * said where that leaves doubt, as a wrong chapter spoils more than none.
 */

const API = 'https://api.mangaupdates.com/v1/series';
const DAY = 24 * 60 * 60 * 1000;
const KEEP = 14 * DAY;
const TIMEOUT = 10000;
const SAME = 0.85;

export type End = {
  chapter: number;
  /** It ends inside of that chapter, so one goes on with the same */
  within: boolean;
  /** For one that goes on: the episode this was written at */
  asOf?: number;
};
export type LeftOff = End & { manga: Related };

type Part = End & { tag: string };

/** Every "Chap 63 (S1)" of it */
export function partsIn(text: string): Part[] {
  // What was left out has chapters too.
  const plain = text.replace(/\b(?:skips?|abridged)\b[^/]*/gi, ' ');
  const parts: Part[] = [];
  plain.split('/').forEach((piece) => {
    const found = piece.match(
      /\bch(?:ap(?:ter)?)?s?\.?\s*(\d+(?:\.\d+)?)(.*)$/i,
    );
    if (!found) return;
    const [, chapter, rest] = found;
    const tag = rest.match(/\(([^)]*)\)/)?.[1] ?? '';
    const asOf = tag.match(/as of ep(?:isode)?\.?\s*(\d+)/i)?.[1];
    // "S4 EP1" is where a season begins, or a part of it.
    if (!asOf && /\bep(?:isode)?s?\.?\s*\d/i.test(tag)) return;
    parts.push({
      chapter: Number(chapter),
      within: /\bpage\b/i.test(rest.replace(/\(.*/, '')),
      tag: asOf ? '' : tag,
      ...(asOf && { asOf: Number(asOf) }),
    });
  });
  return parts;
}

/** Which season of its series one is, and which part of that */
export type Place = { season?: number; part?: number };

const ROMAN: Record<string, number> = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };

/**
 * What its names say. Counting the seasons before it won't do: MangaUpdates
 * counts some differently, or not at all.
 */
export function placeIn({
  romaji,
  english,
  synonyms,
}: Pick<Work, 'romaji' | 'english' | 'synonyms'>): Place {
  const spelled = (name: string) =>
    name.match(/\bseason\s*(\d+)\b/i)?.[1] ??
    name.match(/\b(\d+)(?:st|nd|rd|th)\s+season\b/i)?.[1];
  const numbered = (name: string) => {
    const plain = name.replace(/[\s:–-]+(?:part|cour)\s*\d+$/i, '');
    const roman = plain.match(/\s(ii|iii|iv|v|vi)$/i)?.[1];
    return roman
      ? ROMAN[roman.toLowerCase()]
      : plain.match(/\D\s([2-9])$/)?.[1];
  };
  const titles = [romaji, english];
  const said = (names: string[], read: (name: string) => unknown) => [
    ...new Set(names.flatMap((name) => Number(read(name)) || [])),
  ];
  const [season, other] =
    [
      said(titles, spelled),
      said(titles, numbered),
      said(synonyms, spelled),
    ].find((list) => list.length) ?? [];
  const [part] = said(
    titles,
    (name) =>
      name.match(/\b(?:part|cour)\s*(\d+)\b/i)?.[1] ??
      name.match(/\b(\d+)(?:st|nd|rd|th)\s+cour\b/i)?.[1],
  );
  return { season: other ? undefined : season, part };
}

const tagPlace = (tag: string): Place => {
  const [, season, part] =
    tag.match(/\bs(?:eason)?\s*0*(\d+)(?:\s*p(?:art)?\s*(\d+))?\b/i) ??
    tag.match(/\b(\d+)(?:st|nd|rd|th)\s+season\b/i) ??
    [];
  return {
    season: Number(season) || undefined,
    part: Number(part) || undefined,
  };
};

const last = (parts: Part[]) =>
  parts.length
    ? parts.reduce((a, b) => (b.chapter > a.chapter ? b : a))
    : undefined;

/** What is named in it: "Reze" in "Reze Movie" */
const nameIn = (tag: string) =>
  normalize(tag.replace(/\b(?:the|movie|film|arc|ova|\d)\b/gi, ' '));

/**
 * Where a season or movie ends. `whole` is whether nothing of its season comes
 * after it, `only` whether there is no other season.
 */
export function endOf(
  text: string,
  work: Pick<Work, 'romaji' | 'english' | 'synonyms' | 'format' | 'year'>,
  place: Place,
  { whole, only }: { whole: boolean; only: boolean },
): End | null {
  const parts = partsIn(text);
  const found = () => {
    const names = [work.romaji, work.english].map(normalize);
    const named = parts.filter(({ tag }) => {
      const name = tagPlace(tag).season ? '' : nameIn(tag);
      return name.length > 3 && names.some((one) => one.includes(name));
    });
    if (named.length === 1) return named[0];
    if (work.format === 'MOVIE') {
      const films = parts.filter(({ tag }) => /\b(?:movie|film)\b/i.test(tag));
      return films.length === 1 && !nameIn(films[0].tag) ? films[0] : undefined;
    }
    const dated = parts.filter(({ tag }) => tag.trim() === String(work.year));
    if (dated.length === 1) return dated[0];
    if (!place.season) return undefined;
    const mine = parts.filter(
      ({ tag }) => tagPlace(tag).season === place.season,
    );
    const exact = place.part
      ? mine.filter(({ tag }) => tagPlace(tag).part === place.part)
      : [];
    if (exact.length) return last(exact);
    if (mine.length) return whole ? last(mine) : undefined;
    // Written before there was a second season
    return only && place.season === 1 && parts.length === 1 && !parts[0].tag
      ? parts[0]
      : undefined;
  };
  const end = found();
  if (!end) return null;
  const { chapter, within, asOf } = end;
  return { chapter, within, ...(asOf && { asOf }) };
}

const isSeries = ({ type, format }: Work) =>
  type === 'ANIME' && /^(TV|TV_SHORT|ONA)$/.test(format);

/** What comes before or after it, of the seasons */
export const seasonBeside = (work: WithRelated, relation: string) =>
  work.related.find((one) => one.relation === relation && isSeries(one));

/** What the story goes on with: a season, or else a film. Not before it's out */
export const sequelOf = (work: WithRelated) => {
  const after = work.related.filter(
    ({ relation, upcoming }) => relation === 'SEQUEL' && !upcoming,
  );
  return (
    after.find(isSeries) ??
    after.find(({ type, format }) => type === 'ANIME' && format === 'MOVIE')
  );
};

/** "Season 2", "Part 2", or what it is when its names don't say */
export function partName(
  work: Pick<Work, 'romaji' | 'english' | 'synonyms' | 'format'>,
) {
  if (work.format === 'MOVIE') return 'the movie';
  const { season, part } = placeIn(work);
  if (part && part > 1) {
    return season ? `Season ${season} Part ${part}` : `Part ${part}`;
  }
  return season ? `Season ${season}` : 'the next season';
}

/**
 * Its place, with that of the season before for a second part, which often
 * doesn't say which season it is of.
 */
async function placeOf(work: WithRelated): Promise<Place> {
  const own = placeIn(work);
  if (own.season || !isSeries(work)) return own;
  const before = seasonBeside(work, 'PREQUEL');
  if (!before) {
    // One that continues a film isn't the first.
    return work.related.some(({ relation }) => relation === 'PREQUEL')
      ? own
      : { ...own, season: 1 };
  }
  if ((own.part ?? 1) < 2) return own;
  const { season } = placeIn(before);
  if (season) return { ...own, season };
  const earlier = await getRelated(before.id);
  return earlier && !seasonBeside(earlier, 'PREQUEL')
    ? { ...own, season: 1 }
    : own;
}

/** The manga it was made from, or that of the same novel */
export const mangaOf = (work: WithRelated) =>
  ['SOURCE', 'ADAPTATION', 'ALTERNATIVE']
    .flatMap((relation) =>
      work.related.filter((one) => one.relation === relation),
    )
    .find(({ type, format }) => type === 'MANGA' && format === 'MANGA');

type Found = {
  results: {
    hit_title: string;
    record: { series_id: number; title: string; type: string; year: string };
  }[];
};

async function ask<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    signal: AbortSignal.timeout(TIMEOUT),
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) throw new Error(`MangaUpdates answered ${response.status}`);
  return response.json();
}

/** Which of the results is the manga; those named after it have other years. */
export function pickManga(
  manga: Pick<Work, 'romaji' | 'english' | 'year'>,
  { results }: Found,
) {
  const names = [manga.romaji, manga.english].filter(Boolean).map(normalize);
  const [best] = results
    .filter(
      ({ record }) =>
        !manga.year || Math.abs(Number(record.year) - manga.year) <= 1,
    )
    .map(({ hit_title: hit, record }) => ({
      id: record.series_id,
      score: Math.max(
        ...[hit, record.title].flatMap((title) =>
          names.map((name) => similarity(name, normalize(title))),
        ),
      ),
    }))
    .sort((a, b) => b.score - a.score);
  return best && best.score >= SAME ? best.id : null;
}

/** What is written there about the ends of its anime; empty for nothing */
async function endsOf(manga: Related): Promise<string> {
  const hit = leftOff.get()[manga.id];
  const now = Date.now();
  if (hit && now - hit.at < KEEP) return hit.text;
  let id: number | null = null;
  // The second name only when the first isn't known there
  // eslint-disable-next-line no-restricted-syntax
  for (const name of new Set([manga.romaji, manga.english].filter(Boolean))) {
    // eslint-disable-next-line no-await-in-loop
    id = pickManga(
      manga,
      await ask<Found>('/search', {
        search: name,
        perpage: 10,
        type: ['Manga', 'Manhwa', 'Manhua'],
      }),
    );
    if (id) break;
  }
  const text = id
    ? ((await ask<{ anime?: { end: string | null } }>(`/${id}`)).anime?.end ??
      '')
    : '';
  leftOff.update((all) => ({
    ...Object.fromEntries(
      Object.entries(all).filter(([, { at }]) => now - at < KEEP),
    ),
    [manga.id]: { at: now, text },
  }));
  return text;
}

/**
 * Where a season or movie ends in its manga, `null` if that isn't known.
 * `count` is how many episodes the site has of it, as some have both parts of
 * a season as one.
 */
export async function findLeftOff(
  id: number,
  count: number,
): Promise<LeftOff | null> {
  const work = await getRelated(id);
  const manga = work && mangaOf(work);
  if (!manga) return null;
  const text = await load(`ends of:${manga.id}`, () => endsOf(manga));
  if (!text) return null;
  const place = await placeOf(work);
  const after = seasonBeside(work, 'SEQUEL');
  const next = after && !after.upcoming ? placeIn(after) : null;
  // "Part 2" of the same season
  const goesOn =
    !!next &&
    (next.part ?? 1) > (place.part ?? 1) &&
    (!next.season || next.season === place.season);
  const both =
    goesOn &&
    !!work.episodes &&
    count >= work.episodes + (after?.episodes ?? 1);
  const end = endOf(
    text,
    work,
    place.part || !both ? place : { season: place.season },
    { whole: !goesOn || both, only: !next },
  );
  // Whoever hasn't seen that many would skip some of it.
  if (!end || (end.asOf && count < end.asOf)) return null;
  return { ...end, manga };
}

/** Which of its chapters to go on with, `undefined` if it isn't there */
export function chapterAfter<T>(
  chapters: T[],
  numberOf: (chapter: T) => number,
  { chapter, within }: End,
) {
  const [next] = chapters
    .map((one) => ({ one, number: numberOf(one) }))
    .filter(({ number }) => (within ? number >= chapter : number > chapter))
    .sort((a, b) => a.number - b.number);
  // Further on something is missing in between.
  return next && next.number <= Math.floor(chapter) + 1 ? next.one : undefined;
}

/** What the one to go on with is called, before it is looked for */
export const nextChapter = ({ chapter, within }: End) =>
  within ? chapter : Math.floor(chapter) + 1;
