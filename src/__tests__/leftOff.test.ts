import {
  chapterAfter,
  endOf,
  partName,
  partsIn,
  pickManga,
  placeIn,
  sequelOf,
} from '../renderer/lib/leftOff';

const work = (
  romaji: string,
  more: Partial<Parameters<typeof endOf>[1]> = {},
) => ({
  romaji,
  english: '',
  synonyms: [],
  format: 'TV',
  year: 2020,
  ...more,
});
const last = { whole: true, only: false };
const chapterOf = (
  text: string,
  of: ReturnType<typeof work>,
  rest = last,
  place = placeIn(of),
) => endOf(text, of, place, rest)?.chapter;

const JJK =
  'Vol 8, Chap 63 (S1) / Vol 16, Chap 137 (S2) / Vol 21, Chap 181 Page 14 (S3)';
const SPY =
  'Vol 7, Chap 38 (S1P2) / Vol 9, Chap 59 (S2) / Vol 13, Chap 87 (S3) Skips Chap 62.5, 68-68.5, 78';
const CSM =
  'Vol 5, Chap 38 (S1) Skips most of Chap 2 / Vol 6, Chap 52 (Reze Movie)';
const SLAYER =
  'Vol 7, Chap 54 Page 4 (S1) / Vol 11, Chap 97 (S2) / Vol 18, Chap 156 (Infinity Castle Movie 1)';

describe('what an anime goes on with', () => {
  const after = (format: string, more = {}) => ({
    ...work('X 2nd Season', { format }),
    id: 2,
    type: 'ANIME' as const,
    relation: 'SEQUEL',
    coverURL: '',
    upcoming: false,
    ...more,
  });
  const sequel = (...related: ReturnType<typeof after>[]) =>
    sequelOf({
      ...work('X'),
      id: 1,
      type: 'ANIME',
      upcoming: false,
      related,
    })?.format;

  test('a season, or else a film, once it is out', () => {
    expect(sequel(after('MOVIE'), after('TV'))).toBe('TV');
    expect(sequel(after('MOVIE'))).toBe('MOVIE');
    expect(sequel(after('TV', { upcoming: true }), after('MOVIE'))).toBe(
      'MOVIE',
    );
    expect(sequel(after('TV', { upcoming: true }))).toBe(undefined);
    expect(sequel(after('OVA'), after('TV', { relation: 'PREQUEL' }))).toBe(
      undefined,
    );
  });

  test('is called what its names say', () => {
    expect(partName(work('Sousou no Frieren 2nd Season'))).toBe('Season 2');
    expect(partName(work('SPY×FAMILY Part 2'))).toBe('Part 2');
    expect(partName(work('Shingeki no Kyojin Season 3 Part 2'))).toBe(
      'Season 3 Part 2',
    );
    expect(partName(work('Kimetsu no Yaiba: Yuukaku-hen'))).toBe(
      'the next season',
    );
    expect(partName(work('Mugen Ressha-hen', { format: 'MOVIE' }))).toBe(
      'the movie',
    );
  });
});

describe('which season it is', () => {
  test('as its names say', () => {
    expect(placeIn(work('Jujutsu Kaisen 2nd Season')).season).toBe(2);
    expect(placeIn(work('Overlord III')).season).toBe(3);
    expect(placeIn(work('SPY×FAMILY Part 2'))).toEqual({
      season: undefined,
      part: 2,
    });
    expect(placeIn(work('Shingeki no Kyojin Season 3 Part 2'))).toEqual({
      season: 3,
      part: 2,
    });
    expect(
      placeIn(
        work('Kaguya-sama: Ultra Romantic', {
          synonyms: ['Kaguya-sama: Love is War Season 3'],
        }),
      ).season,
    ).toBe(3);
  });

  test('unknown when they disagree or say nothing', () => {
    expect(placeIn(work('Kimetsu no Yaiba: Yuukaku-hen')).season).toBe(
      undefined,
    );
    expect(
      placeIn(work('X', { synonyms: ['X Season 2', 'X Season 3'] })).season,
    ).toBe(undefined);
  });
});

describe('the chapter it ends at', () => {
  test('by its season', () => {
    expect(chapterOf(JJK, work('Jujutsu Kaisen 2nd Season'))).toBe(137);
    expect(chapterOf(SPY, work('SPY×FAMILY Season 3'))).toBe(87);
    expect(chapterOf(CSM, work('Chainsaw Man'), last, { season: 1 })).toBe(38);
  });

  test('inside of a chapter', () => {
    expect(endOf(JJK, work('Jujutsu Kaisen'), { season: 3 }, last)).toEqual({
      chapter: 181,
      within: true,
    });
  });

  test('not where only the end of a later part is known', () => {
    const first = work('SPY×FAMILY');
    const place = { season: 1 };
    expect(chapterOf(SPY, first, { whole: false, only: false }, place)).toBe(
      undefined,
    );
    expect(chapterOf(SPY, first, last, place)).toBe(38);
    expect(chapterOf(SPY, first, last, { ...place, part: 2 } as never)).toBe(
      38,
    );
  });

  test('not for a season that is not told apart', () => {
    expect(chapterOf(SLAYER, work('Kimetsu no Yaiba: Yuukaku-hen'))).toBe(
      undefined,
    );
  });

  test('of a movie by its name, or if there is only one', () => {
    const film = (romaji: string, english: string) =>
      work(romaji, { english, format: 'MOVIE' });
    expect(
      chapterOf(CSM, film('Chainsaw Man: Reze-hen', 'The Movie: Reze Arc')),
    ).toBe(52);
    expect(
      chapterOf(SLAYER, film('Mugen-jou', 'Demon Slayer: Infinity Castle')),
    ).toBe(156);
    expect(chapterOf(SLAYER, film('Mugen Ressha', 'Mugen Train'))).toBe(
      undefined,
    );
    expect(chapterOf('Vol 16, Chap 160 (Movie)', film('Kiss', ''))).toBe(160);
  });

  test('by the year, where a series was made twice', () => {
    const text = 'Vol 1, Chap 2 (1998) / Vol 32, Chap 339 (2011) Phantom Rouge';
    expect(chapterOf(text, work('Hunter x Hunter', { year: 2011 }))).toBe(339);
  });

  test('without a season only when there is one', () => {
    const text = 'Vol 4, Chap 28';
    const place = { season: 1 };
    const only = { whole: true, only: true };
    expect(chapterOf(text, work('X'), only, place)).toBe(28);
    expect(chapterOf(text, work('X'), last, place)).toBe(undefined);
    expect(partsIn('Vol 113, Chap 1150 (As of EP 1180)')).toEqual([
      { chapter: 1150, within: false, tag: '', asOf: 1180 },
    ]);
  });

  test('not where a season only begins', () => {
    expect(partsIn('Vol 19, Chap 78 (S4 EP1)')).toEqual([]);
  });
});

test('the chapter to go on with', () => {
  const list = [140, 139, 138, 137.5, 137];
  const next = (chapter: number, within = false, chapters = list) =>
    chapterAfter(chapters, (n) => n, { chapter, within });
  expect(next(137)).toBe(137.5);
  expect(next(138)).toBe(139);
  expect(next(138, true)).toBe(138);
  expect(next(140)).toBe(undefined);
  expect(next(100)).toBe(undefined);
});

test('the manga itself, not what is named after it', () => {
  const result = (id: number, title: string, year: string) => ({
    hit_title: title,
    record: { series_id: id, title, type: 'Manga', year },
  });
  const manga = { romaji: 'Sousou no Frieren', english: '', year: 2020 };
  expect(
    pickManga(manga, {
      results: [
        result(1, 'Sousou no Frieren Anthology', '2023'),
        result(2, 'Sousou no Frieren', '2020'),
      ],
    }),
  ).toBe(2);
  expect(
    pickManga(manga, { results: [result(3, 'Sousou no Limit', '2020')] }),
  ).toBe(null);
});
