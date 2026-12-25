/**
 * What the site doesn't say about its novels. Most have only an Arabic title
 * there, which finds nothing elsewhere, so they are listed by hand, by their
 * id or slug. One that isn't here is shown as the site has it.
 */
export type KnownNovel = {
  /** As it is published in English */
  title: string;
  author?: string;
  /** On AniList: the novel, or else a manga or an anime made from it */
  anilistId?: number;
  /** When that number is an anime's, whose page has another address */
  anilistKind?: 'anime';
  /** The anime made from it, by its number on MyAnimeList */
  animeId?: number;
  /** The published one; the site's own stands in for it where there is none */
  coverURL?: string;
};

const REZERO = 'Re:ZERO -Starting Life in Another World-';

const aniList = (name: string) =>
  `https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/${name}.jpg`;
/** By the number in the book's address there */
const webnovel = (book: string) =>
  `https://book-pic.webnovel.com/bookcover/${book}?imageMogr2/thumbnail/600x`;
const wuxiaworld = (name: string) =>
  `https://cdn.wuxiaworld.com/images/covers/${name}.webp`;
const openLibrary = (cover: number) =>
  `https://covers.openlibrary.org/b/id/${cover}-L.jpg`;

const novels: Record<string, KnownNovel> = {
  np_585888cf151f: { title: 'Eternally Regressing Knight', anilistId: 177706 },
  np_eaa5f67ab1d5: {
    title: 'My Vampire System',
    author: 'JKSManga',
    anilistId: 194941,
    coverURL: webnovel('16709365405930105'),
  },
  np_96e54aba3e6e: {
    title: "Swordmaster's Youngest Son",
    anilistId: 149332,
  },
  np_9538c69baac0: {
    title: 'Mushoku Tensei: Jobless Reincarnation',
    anilistId: 85470,
    animeId: 39535,
    coverURL: aniList('nx85470-jt6BF9tDWB2X'),
  },
  np_9e6961dc18e5: { title: 'My Longevity Simulation' },
  'the-beginning-after-the-end': {
    title: 'The Beginning After the End',
    author: 'TurtleMe',
    anilistId: 183161,
    anilistKind: 'anime',
    animeId: 60146,
    coverURL: openLibrary(14815307),
  },
  np_6adc5d24bfde: {
    title: 'Pursuit of the Truth',
    author: 'Er Gen',
    coverURL: webnovel('7853880705001905'),
  },
  np_bce3c5dd14e9: {
    title: 'Against the Gods',
    author: 'Mars Gravity',
    anilistId: 107520,
    animeId: 50230,
    coverURL: wuxiaworld('atg'),
  },
  np_b091377520b5: {
    title: `${REZERO} (Web Novel)`,
    anilistId: 85737,
    animeId: 31240,
  },
  np_3ebe8e661a1b: {
    title: REZERO,
    anilistId: 85737,
    animeId: 31240,
    coverURL: aniList('bx85737-WkWOr5EgwPyo'),
  },
  np_a23040e8d426: { title: 'Re:Zero – If Story', animeId: 31240 },
  np_19c9a852f539: {
    title: `${REZERO} Ex`,
    anilistId: 87262,
    animeId: 31240,
    coverURL: aniList('bx87262-XM88VAxx3lZu'),
  },
  np_057b3b36a85b: { title: "Turns Out, I'm in a Villain Clan!" },
  np_f21b4c15156f: { title: 'Mysteries of the Immortal Puppet Master' },
  np_7b077ea28935: {
    title: 'Sword Art Online',
    anilistId: 51479,
    animeId: 11757,
    coverURL: aniList('nx51479-ufMREP6e1UkT'),
  },
  np_058f0b7713e8: {
    title: 'Lightning Is the Only Way',
    coverURL: webnovel('17535498906472605'),
  },
  np_82374020d7df: { title: '12 Hours After' },
  np_70111cdc340e: { title: 'Worm' },
  'lord-of-mysteries': {
    title: 'Lord of Mysteries',
    author: 'Cuttlefish That Loves Diving',
    anilistId: 137667,
    anilistKind: 'anime',
    animeId: 49818,
    coverURL: webnovel('11022733006234505'),
  },
  'servant-of-shadows': {
    title: 'Shadow Slave',
    author: 'Guiltythree',
    coverURL: webnovel('22196546206090805'),
  },
  np_0debd8715927: { title: 'The Game at Carousel' },
  'novel-2dcf5bc69a464960a177611a0c7838a7': {
    title:
      'WorldEnd: What Do You Do at the End of the World? Are You Busy? Will You Save Us?',
    anilistId: 87284,
    animeId: 33502,
    coverURL: aniList('bx87284-Drq2dMfE67cf'),
  },
  np_6f18e90c20b5: {
    title: 'Perfect Secret Love: The Bad New Wife Is a Little Sweet',
    author: 'Jiong Jiong You Yao',
    anilistId: 129120,
    coverURL: webnovel('8600631606000605'),
  },
  np_585a680284d6: {
    title: 'Mysterious Revival',
    anilistId: 217630,
    anilistKind: 'anime',
    animeId: 62746,
  },
  np_a6c89a38059c: {
    title: 'Fake Professor, Misunderstood as Strong',
    coverURL: webnovel('28613155508114405'),
  },
  'work-1796913242794': {
    title: "Emperor's Domination",
    author: 'Yan Bi Xiao Sheng',
    anilistId: 147491,
    coverURL: wuxiaworld('emperor'),
  },
  np_20f886ac497e: { title: 'Martial World', coverURL: wuxiaworld('mw') },
  np_f4007fff49ff: {
    title: 'I Want to Eat Your Pancreas',
    author: 'Yoru Sumino',
    anilistId: 99609,
    animeId: 36098,
    coverURL: openLibrary(10270475),
  },
  np_45b774b52ccd: {
    title: 'Violet Evergarden',
    anilistId: 97298,
    animeId: 33352,
    coverURL: aniList('bx97298-2KETOAaDaTw7'),
  },
  np_f11c94fc14e9: {
    title: 'Renegade Immortal',
    author: 'Er Gen',
    anilistId: 85986,
    animeId: 55809,
    coverURL: wuxiaworld('rge'),
  },
  'kusuriya-no-hitorigoto': {
    title: 'The Apothecary Diaries',
    anilistId: 99026,
    animeId: 54492,
    coverURL: aniList('nx99026-5Eg650WAd9Rj'),
  },
  'omniscient-reader-s-viewpoint': {
    title: "Omniscient Reader's Viewpoint",
    author: 'Sing Shong',
    anilistId: 119257,
    animeId: 59230,
    coverURL: openLibrary(14321241),
  },
  'work-1793633445534': {
    title: "Kingdom's Bloodline",
    coverURL: webnovel('9664912305003405'),
  },
  'reverend-insanity': {
    title: 'Reverend Insanity',
    author: 'Gu Zhen Ren',
    anilistId: 108050,
    coverURL: webnovel('7996858406002505'),
  },
  'how-to-die-in-a-company-that-turned-into-a-labyrinth': {
    title: 'How to Die in a Company That Turned Into a Labyrinth',
  },
};

export const knownNovel = (work: {
  id: string;
  slug: string | null;
}): KnownNovel | undefined => novels[work.id] ?? novels[work.slug ?? ''];

const plain = (name: string) =>
  name
    .toLowerCase()
    .replace(/\bthe\b/g, '')
    .replace(/[^a-z0-9]/g, '');

/** The same ones on another site, by any of the names it has for them */
export function novelCalled(names: string[]): KnownNovel | undefined {
  const wanted = new Set(names.map(plain).filter(Boolean));
  return Object.values(novels).find(({ title }) => wanted.has(plain(title)));
}
