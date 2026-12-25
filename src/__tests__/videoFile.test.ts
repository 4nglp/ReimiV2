/** @jest-environment node */
import videoFile from '../main/videoFile';

const PART = 512 * 1024;
const file = new Uint8Array(PART * 40 + 123).map((_, i) => (i * 7) % 251);
const URL = 'https://host/video.mp4';

type Host = {
  fail?: (from: number, time: number) => boolean;
  whole?: boolean;
  /** Of a file too large to have here */
  size?: number;
};

function host({ fail, whole, size }: Host = {}) {
  const asked: number[] = [];
  const signals: AbortSignal[] = [];
  let now = 0;
  let most = 0;
  const get = async (
    _: string,
    init: { headers: { range: string }; signal: AbortSignal },
  ) => {
    if (whole) return new Response(file.slice(0, 10), { status: 200 });
    const [, from, to] = init.headers.range.match(/(\d+)-(\d+)/)!;
    const time = asked.filter((at) => at === Number(from)).length;
    asked.push(Number(from));
    signals.push(init.signal);
    now += 1;
    most = Math.max(most, now);
    await new Promise((resolve) => {
      setTimeout(resolve, 2);
    });
    now -= 1;
    if (fail?.(Number(from), time)) throw new Error('Cut off');
    const part = size ? new Uint8Array(PART) : file.slice(+from, +to + 1);
    return new Response(part, {
      status: 206,
      headers: {
        'content-range': `bytes ${from}-${to}/${size ?? file.length}`,
      },
    });
  };
  return { get, asked, signals, most: () => most };
}

const bytes = async (res: Response) => Buffer.from(await res.arrayBuffer());

describe('a video file in parts', () => {
  test('arrives whole and in order, over five connections', async () => {
    const { get, most } = host();
    const res = await videoFile(URL, null, get);
    expect(res.status).toBe(206);
    expect(res.headers.get('content-length')).toBe(String(file.length));
    expect((await bytes(res)).equals(Buffer.from(file))).toBe(true);
    expect(most()).toBe(5);
  });

  test('from the place the player asks for', async () => {
    const from = PART * 30 + 77;
    const res = await videoFile(URL, `bytes=${from}-`, host().get);
    expect(res.headers.get('content-range')).toBe(
      `bytes ${from}-${file.length - 1}/${file.length}`,
    );
    expect((await bytes(res)).equals(Buffer.from(file.slice(from)))).toBe(true);
  });

  test('only as much as is asked for', async () => {
    const res = await videoFile(URL, 'bytes=10-19', host().get);
    expect([...(await bytes(res))]).toEqual([...file.slice(10, 20)]);
  });

  test('a part that is cut off is asked for again', async () => {
    const { get } = host({ fail: (from, time) => from > 0 && time === 0 });
    const res = await videoFile(URL, null, get);
    expect((await bytes(res)).equals(Buffer.from(file))).toBe(true);
  });

  test('fails when a part never comes', async () => {
    const { get } = host({ fail: (from) => from === PART * 3 });
    const res = await videoFile(URL, null, get);
    await expect(res.arrayBuffer()).rejects.toThrow('Cut off');
  });

  test('stays a little ahead only, and stops when the player leaves', async () => {
    const { get, asked, signals } = host({ size: PART * 500 });
    const res = await videoFile(URL, null, get);
    await new Promise((resolve) => {
      setTimeout(resolve, 1500);
    });
    expect(asked).toHaveLength(128);
    await res.body!.cancel();
    expect(signals.every(({ aborted }) => aborted)).toBe(true);
  });

  test('a host that does not do parts is passed on', async () => {
    const res = await videoFile(URL, null, host({ whole: true }).get);
    expect(res.status).toBe(200);
  });
});
