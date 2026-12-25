/**
 * Some hosts give each connection little more than a video takes, so it stops
 * in its busier scenes. This brings a file in parts over several connections
 * and hands them on in order, as if it came over one.
 */

const CONNECTIONS = 5;
const PART = 512 * 1024;
/**
 * Parts to have ahead of the player: 64 MB. An opening can take four times as
 * much as the rest, more than comes in, so the calm minute before it has to
 * bring most of it.
 */
const AHEAD = 128;
/** Without anything arriving for this long, a part is asked for again */
const SILENT = 8000;
const TRIES = 4;

type Asking = Pick<Request, 'cache' | 'signal'> & {
  headers: { range: string };
};
type Fetch = (url: string, init: Asking) => Promise<Response>;

type Part = {
  /** The bytes still to come, both included */
  from: number;
  to: number;
  chunks: Uint8Array[];
  done: boolean;
};

/** "bytes=100-" and "bytes=100-199"; anything else is the whole file */
function rangeOf(header: string | null) {
  const [, from, to] = header?.match(/^bytes=(\d+)-(\d*)$/) ?? [];
  return { from: Number(from ?? 0), to: to ? Number(to) : Infinity };
}

/** Answers a request for `url`, whose `range` is the one the player asks for */
export default async function videoFile(
  url: string,
  range: string | null,
  get: Fetch,
): Promise<Response> {
  const asked = rangeOf(range);
  const control = new AbortController();

  /** Gives the answer up when nothing comes, or when the player has left */
  const ask = async (from: number, to: number) => {
    const silence = new AbortController();
    let timer = setTimeout(() => silence.abort(), SILENT);
    const heard = () => {
      clearTimeout(timer);
      timer = setTimeout(() => silence.abort(), SILENT);
    };
    const quit = () => clearTimeout(timer);
    try {
      const res = await get(url, {
        headers: { range: `bytes=${from}-${to}` },
        // The cache lets only one at a time have the same address.
        cache: 'no-store',
        signal: AbortSignal.any([control.signal, silence.signal]),
      });
      return { res, heard, quit };
    } catch (error) {
      quit();
      throw error;
    }
  };

  const first = await ask(
    asked.from,
    Math.min(asked.from + PART - 1, asked.to),
  );
  const size = Number(first.res.headers.get('content-range')?.split('/')[1]);
  if (first.res.status !== 206 || !size) {
    // It doesn't do parts, or the file is gone.
    first.quit();
    return first.res;
  }

  const last = Math.min(asked.to, size - 1);
  const parts: Part[] = [];
  let next = asked.from;
  let busy = 0;
  let failed: unknown;
  let wake = () => {};
  const news = () =>
    new Promise<void>((resolve) => {
      wake = resolve;
    });

  const bring = async (part: Part, begun?: typeof first) => {
    busy += 1;
    let answer = begun;
    for (let tries = 1; !part.done && !control.signal.aborted; tries += 1) {
      try {
        // Again from where it stopped
        // eslint-disable-next-line no-await-in-loop
        answer ??= await ask(part.from, part.to);
        const { res, heard } = answer;
        if (res.status !== 206) throw new Error(`Answered ${res.status}`);
        const reader = res.body!.getReader();
        for (;;) {
          // eslint-disable-next-line no-await-in-loop
          const { done, value } = await reader.read();
          if (done) break;
          heard();
          part.chunks.push(value);
          part.from += value.byteLength;
          wake();
        }
        if (part.from <= part.to) throw new Error('Ended too early');
        part.done = true;
      } catch (error) {
        if (tries === TRIES) {
          failed = error;
          break;
        }
      } finally {
        answer?.quit();
        answer = undefined;
      }
    }
    busy -= 1;
    // eslint-disable-next-line no-use-before-define
    fill();
    wake();
  };

  const add = (begun?: typeof first) => {
    const to = Math.min(next + PART - 1, last);
    const part = { from: next, to, chunks: [], done: false };
    next = to + 1;
    parts.push(part);
    bring(part, begun);
  };

  const fill = () => {
    while (
      busy < CONNECTIONS &&
      parts.length < AHEAD &&
      next <= last &&
      !failed &&
      !control.signal.aborted
    ) {
      add();
    }
  };

  add(first);
  fill();

  const body = new ReadableStream<Uint8Array>(
    {
      async pull(stream) {
        for (;;) {
          const [part] = parts;
          const chunk = part?.chunks.shift();
          if (chunk) {
            stream.enqueue(chunk);
            return;
          }
          if (!part) {
            stream.close();
            return;
          }
          if (part.done) {
            parts.shift();
            fill();
          } else if (failed) {
            control.abort();
            stream.error(failed);
            return;
          } else {
            // eslint-disable-next-line no-await-in-loop
            await news();
          }
        }
      },
      cancel() {
        control.abort();
        wake();
      },
    },
    { highWaterMark: 0 },
  );

  return new Response(body, {
    status: 206,
    headers: {
      'content-type': first.res.headers.get('content-type') ?? 'video/mp4',
      'content-length': String(last - asked.from + 1),
      'content-range': `bytes ${asked.from}-${last}/${size}`,
      'accept-ranges': 'bytes',
    },
  });
}
