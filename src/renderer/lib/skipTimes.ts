/*
 * Where the intro and the credits are, from aniskip.com. Viewers mark them by
 * hand, so older and popular anime have them and brand new ones often don't.
 */
export type Skip = {
  kind: 'intro' | 'credits' | 'recap';
  start: number;
  end: number;
};

const kinds: Record<string, Skip['kind']> = {
  op: 'intro',
  'mixed-op': 'intro',
  ed: 'credits',
  'mixed-ed': 'credits',
  recap: 'recap',
};

/** Another cut of the episode has its intro somewhere else */
const SAME_LENGTH = 10;

export async function getSkips(
  malId: number,
  episode: string,
  duration: number,
): Promise<Skip[]> {
  const types = Object.keys(kinds)
    .map((kind) => `types[]=${kind}`)
    .join('&');
  const res = await fetch(
    `https://api.aniskip.com/v2/skip-times/${malId}/${episode}?${types}&episodeLength=0`,
  );
  // 404 is its answer for an episode nobody marked.
  if (!res.ok) return [];
  const { results = [] } = await res.json();
  return results
    .filter(
      (it: { episodeLength: number }) =>
        Math.abs(it.episodeLength - duration) <= SAME_LENGTH,
    )
    .map(
      (it: {
        skipType: string;
        interval: { startTime: number; endTime: number };
      }) => ({
        kind: kinds[it.skipType],
        start: it.interval.startTime,
        end: Math.min(it.interval.endTime, duration),
      }),
    );
}
