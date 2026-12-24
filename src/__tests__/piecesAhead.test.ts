import type { Fragment, FragmentLoaderContext } from 'hls.js';
import piecesAhead from '../renderer/lib/piecesAhead';

/** As in the loader */
const PART = 400 * 1000;
/** Every piece has this many parts, but for the last one's end */
const SIZE = 2.5 * PART;

type Asked = {
  /** "<piece>/<part>" */
  name: string;
  aborted: () => boolean;
  answer: (status?: number) => Promise<void>;
};

const all = Array.from(
  { length: 20 },
  (_, sn) => ({ sn, url: `/${sn}` }) as unknown as Fragment,
);
const after = ({ sn }: Fragment) =>
  all.filter((piece) => Number(piece.sn) > Number(sn));
const settle = async () => {
  for (let i = 0; i < 30; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
};

let asked: Asked[];
const names = () => asked.map(({ name }) => name);
const answer = (name: string, status?: number) =>
  asked
    .filter((one) => one.name === name)
    .pop()!
    .answer(status);

beforeEach(() => {
  asked = [];
  // jsdom has neither
  Object.assign(AbortSignal, {
    timeout: () => new AbortController().signal,
    any: ([signal]: AbortSignal[]) => signal,
  });
  global.fetch = jest.fn(
    (
      url: string,
      { signal, headers }: { signal: AbortSignal; headers: { range: string } },
    ) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')));
        const from = Number(headers.range.match(/\d+/)![0]);
        const length = Math.min(PART, SIZE - from);
        const part = from / PART;
        asked.push({
          name: `${url.slice(1)}/${part}`,
          aborted: () => signal.aborted,
          answer: async (status = 206) => {
            resolve({
              ok: status < 300,
              status,
              headers: {
                get: () =>
                  status === 206
                    ? `bytes ${from}-${from + length - 1}/${SIZE}`
                    : null,
              },
              arrayBuffer: async () =>
                new Uint8Array(status === 200 ? 7 : length).fill(part + 1)
                  .buffer,
            } as unknown as Response);
            await settle();
          },
        });
      }),
  ) as unknown as typeof fetch;
});

function setup() {
  const { Loader, stop } = piecesAhead(after);
  const load = (sn: number) => {
    const loader = new Loader();
    const calls = {
      onSuccess: jest.fn(),
      onError: jest.fn(),
      onAbort: jest.fn(),
    };
    loader.load(
      { url: `/${sn}`, frag: all[sn] } as unknown as FragmentLoaderContext,
      {} as never,
      { ...calls, onTimeout: jest.fn() },
    );
    return { loader, ...calls };
  };
  return { load, stop };
}

describe('piecesAhead', () => {
  it('uses five connections, for the parts needed first', async () => {
    const { load } = setup();
    load(0);
    // How many parts it has isn't known yet.
    expect(names()).toEqual(['0/0']);
    await answer('0/0');
    expect(names().slice(1)).toEqual(['0/1', '0/2', '1/0']);
    await answer('1/0');
    expect(names().slice(4)).toEqual(['1/1', '1/2', '2/0']);
    await answer('2/0');
    // Two of the first and two of the second are still coming.
    expect(names().slice(7)).toEqual(['2/1']);
  });

  it('puts the parts together in order, whichever comes first', async () => {
    const { load } = setup();
    const { onSuccess } = load(0);
    await answer('0/0');
    await answer('1/0');
    await answer('0/2');
    expect(onSuccess).not.toHaveBeenCalled();
    await answer('0/1');
    const data = new Uint8Array(onSuccess.mock.calls[0][0].data);
    expect(data).toHaveLength(SIZE);
    expect([0, PART - 1, PART, 2 * PART, SIZE - 1].map((i) => data[i])).toEqual(
      [1, 1, 2, 3, 3],
    );
  });

  it('gives a piece that is already here without asking again', async () => {
    const { load } = setup();
    load(0);
    await answer('0/0');
    await answer('1/0');
    await answer('0/1');
    await answer('0/2');
    await answer('1/1');
    await answer('1/2');
    const second = load(1);
    await settle();
    expect(second.onSuccess).toHaveBeenCalledTimes(1);
    expect(names().filter((name) => name === '1/0')).toHaveLength(1);
  });

  it('drops what is on its way after a jump, but not what is still wanted', async () => {
    const { load } = setup();
    const { loader } = load(0);
    await answer('0/0');
    await answer('1/0');
    loader.abort();
    load(1);
    await settle();
    const still = asked.filter(({ aborted }) => !aborted());
    expect(still.map(({ name }) => name)).toEqual(['1/0', '1/1', '1/2', '2/0']);
    load(9);
    await settle();
    expect(asked[asked.length - 1].name).toBe('9/0');
    expect(asked.filter(({ aborted }) => !aborted())).toHaveLength(1);
  });

  it('takes the whole piece from a host that has no parts', async () => {
    const { load } = setup();
    const { onSuccess } = load(0);
    await answer('0/0', 200);
    expect(onSuccess.mock.calls[0][0].data.byteLength).toBe(7);
  });

  it('says so when it is aborted, and nothing after that', async () => {
    const { load } = setup();
    const { loader, onAbort, onError } = load(0);
    loader.abort();
    await answer('0/0', 404);
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('asks anew for one that failed, when its turn comes', async () => {
    const { load } = setup();
    load(0);
    await answer('0/0');
    await answer('1/0', 503);
    expect(names().filter((name) => name === '1/0')).toHaveLength(1);
    const second = load(1);
    await settle();
    expect(names().filter((name) => name === '1/0')).toHaveLength(2);
    await answer('1/0', 404);
    expect(second.onError.mock.calls[0][0].code).toBe(404);
  });

  it('stops everything in the end', async () => {
    const { load, stop } = setup();
    load(0);
    await answer('0/0');
    stop();
    await settle();
    expect(asked).toHaveLength(4);
    expect(asked.every(({ aborted }) => aborted())).toBe(true);
  });
});
