import {
  RawEpisode,
  dataIn,
  getLatestEpisodes,
  inOrder,
  joined,
  labelOf,
} from '../renderer/ext/anizone';
import { pickDated } from '../renderer/lib/anilistAnime';

const cursor = (sort: number) => btoa(JSON.stringify({ sort, id: 9 }));
const part = (from: number, to: number, last = to) => ({
  items: Array.from({ length: to - from + 1 }, (_, i) => from + i),
  next: cursor(last),
});

const episode = (
  slug: string,
  airDate: string | null = null,
  more: Partial<RawEpisode> = {},
): RawEpisode => ({
  slug,
  title_list: null,
  type: /^\d/.test(slug) ? 'Regular Episode' : 'Special',
  air_date: airDate,
  videos_count: 1,
  snapshot: null,
  ...more,
});

describe('the latest episodes', () => {
  const before = global.fetch;
  afterEach(() => {
    global.fetch = before;
  });

  const page = `<main><div wire:snapshot='{"name":"pages.x"}'></div></main><script data-csrf="t"></script>`;
  const some = [
    {
      ...episode('12'),
      anime: { slug: 'a', main_title: 'A', title_list: null },
    },
  ];
  /** Answers with these lists, one after another */
  const answers = (...lists: unknown[][]) => {
    global.fetch = jest.fn(async (address: string) => ({
      ok: true,
      status: 200,
      text: async () => page,
      json: async () => {
        const items = address.includes('livewire') ? lists.shift() : [];
        return {
          components: [
            {
              snapshot: '',
              effects: { dispatches: [{ params: { items, hasMore: false } }] },
            },
          ],
        };
      },
    })) as never;
  };

  test('the token is our own, whatever cookies stored pages come with', async () => {
    const kept: string[] = [];
    /** What the site takes for ours, and how often it gave one */
    let cookie = '';
    let given = 0;
    global.fetch = jest.fn(
      async (address: string, options: { credentials?: string } = {}) => {
        const stored = !address.includes('?t=');
        if (!stored) given += 1;
        const token = stored ? 'theirs' : `ours${given}`;
        if (address.includes('livewire')) {
          const sent = JSON.parse((options as { body: string }).body);
          const fine = sent._token === cookie && cookie !== 'ours1';
          kept.push(`${sent._token} ${fine}`);
          return {
            ok: fine,
            status: fine ? 200 : 419,
            json: async () => ({
              components: [
                {
                  snapshot: '',
                  effects: {
                    dispatches: [{ params: { items: some, hasMore: false } }],
                  },
                },
              ],
            }),
          };
        }
        if (options.credentials !== 'omit') cookie = token;
        return {
          ok: true,
          status: 200,
          text: async () => page.replace('"t"', `"${token}"`),
        };
      },
    ) as never;
    await jest.isolateModulesAsync(async () => {
      const fresh = await import('../renderer/ext/anizone');
      expect(await fresh.getLatestEpisodes(1)).toHaveLength(1);
    });
    // The first one had run out, so another was asked for once.
    expect(kept).toEqual(['ours1 false', 'ours2 true']);
  });

  test('an empty list is asked for again, and never kept', async () => {
    answers([], []);
    await expect(getLatestEpisodes(1)).rejects.toThrow('no episodes');
    answers([], some);
    expect(await getLatestEpisodes(1)).toMatchObject([
      { title: 'A', path: 'anizone:12:a' },
    ]);
  });
});

describe('its pages', () => {
  test('what is in their scripts is read, quotes and all', () => {
    const html = String.raw`x: JSON.parse('[{\u0022a\u0022:\u0022It\\u2019s \\\u0022so\\\u0022 \u0026 so\u0022,\u0022b\u0022:\u0022http:\\\/\\\/x\u0022}]'),`;
    expect(dataIn(html, 'x:')).toEqual([
      [{ a: 'It’s "so" & so', b: 'http://x' }],
    ]);
    expect(dataIn(html, 'y:')).toEqual([]);
  });

  test('episodes and specials have their names', () => {
    expect(labelOf('12')).toBe('Episode 12');
    expect(labelOf('s2')).toBe('Special 2');
  });
});

describe('long lists', () => {
  test('parts that go on without a gap are put together', () => {
    const { items, next } = joined(
      [part(25, 48), part(48, 71), { items: [71, 72], next: null }],
      [24, 47, 70],
    );
    expect(new Set(items).size).toBe(48);
    expect(next).toBeNull();
  });

  test('where one is missing, it goes on from there', () => {
    // Several at one place, so the first part ends before the second begins
    const { items, next } = joined([part(25, 40, 40), part(48, 71)], [24, 47]);
    expect(items[items.length - 1]).toBe(40);
    expect(next).toBe(cursor(40));
  });
});

describe('the order of episodes', () => {
  const slugs = (list: RawEpisode[]) => inOrder(list).map(({ slug }) => slug);

  test('a special comes after what was out by then', () => {
    expect(
      slugs([
        episode('1', '2024-01-01'),
        episode('2', '2024-01-08'),
        episode('3', '2024-01-15'),
        episode('s1', '2024-01-10'),
        episode('s2'),
      ]),
    ).toEqual(['1', '2', 's1', '3', 's2']);
  });

  test('a film in parts is kept, unless it is there as a whole', () => {
    const other = { type: 'Other' };
    const parts = [episode('o1', null, other), episode('o2', null, other)];
    expect(slugs(parts)).toEqual(['o1', 'o2']);
    expect(slugs([episode('1'), ...parts])).toEqual(['1']);
    expect(labelOf('o2')).toBe('Part 2');
  });

  test('trailers, repeats and those without a video are left out', () => {
    expect(
      slugs([
        episode('1'),
        episode('1'),
        episode('t1', null, { type: 'Trailer/Promo/Ads' }),
        episode('2', null, { videos_count: 0 }),
      ]),
    ).toEqual(['1']);
  });
});

describe('seasons told apart by the year', () => {
  const media = (
    romaji: string,
    year: number,
    episodes: number,
    english = '',
  ) => ({
    title: { romaji, english },
    synonyms: [],
    episodes,
    seasonYear: year,
    startDate: { year },
  });
  const pick = (
    title: string,
    year: number,
    count: number,
    list: ReturnType<typeof media>[],
    also: string[] = [],
  ) =>
    pickDated({ title, also, year, eps: Array.from({ length: count }) }, list)
      ?.title.romaji;

  const spies = [
    media('SPY×FAMILY', 2022, 12),
    media('SPY×FAMILY Part 2', 2022, 13),
    media('SPY×FAMILY Season 2', 2023, 12),
    media('SPY×FAMILY Season 3', 2025, 13),
  ];

  test('the one of that year with a number', () => {
    expect(pick('Spy x Family', 2022, 12, spies)).toBe('SPY×FAMILY');
    expect(pick('Spy x Family (2022)', 2022, 13, spies)).toBe(
      'SPY×FAMILY Part 2',
    );
    expect(pick('Spy x Family (2023)', 2023, 12, spies)).toBe(
      'SPY×FAMILY Season 2',
    );
    expect(pick('Spy x Family (2024)', 2024, 12, spies)).toBeUndefined();
  });

  test('one that was found twice is still one', () => {
    expect(
      pick('Spy x Family (2023)', 2023, 12, [...spies, ...spies.slice(2)]),
    ).toBe('SPY×FAMILY Season 2');
  });

  test('of two in a year, the part that is said', () => {
    const list = [
      media('Yozakura-san Chi no Daisakusen 2nd Season', 2026, 12),
      media('Yozakura-san Chi no Daisakusen 2nd Season Part 2', 2026, 12),
    ];
    expect(pick('Yozakura-san Chi no Daisakusen (2026)', 2026, 12, list)).toBe(
      list[0].title.romaji,
    );
    expect(
      pick('Yozakura-san Chi no Daisakusen (2026 2 Cour)', 2026, 12, list),
    ).toBe(list[1].title.romaji);
  });

  test('none when it could be several', () => {
    const list = [media('Mono II', 2025, 12), media('Mono III', 2025, 12)];
    expect(pick('Mono (2025)', 2025, 12, list)).toBeUndefined();
  });

  test('a remake with the same name is another anime', () => {
    const list = [media('Fruits Basket', 2001, 26)];
    expect(pick('Fruits Basket', 2019, 25, list)).toBeUndefined();
  });

  test('its English name will do', () => {
    const list = [media('Jujutsu Kaisen 0 Movie', 2021, 1, 'JUJUTSU KAISEN 0')];
    expect(
      pick('Gekijouban Jujutsu Kaisen 0', 2021, 1, list, ['Jujutsu Kaisen 0']),
    ).toBe(list[0].title.romaji);
  });
});
