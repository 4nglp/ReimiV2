import type {
  Fragment,
  FragmentLoaderContext,
  Loader,
  LoaderCallbacks,
  LoaderConfiguration,
  LoaderStats,
} from 'hls.js';

/** ok.ru gives each about 2 Mbit/s, which is what 1080p takes */
const CONNECTIONS = 5;
/** A piece is 6 seconds, of 1 to 3 MB. Each connection brings a part of it. */
const PART = 400 * 1000;
/** Pieces to have on the way, with the one that is asked for */
const PIECES = 5;
const TIMEOUT = 30 * 1000;

const newStats = (): LoaderStats => ({
  aborted: false,
  loaded: 0,
  retry: 0,
  total: 0,
  chunkCount: 0,
  bwEstimate: 0,
  loading: { start: 0, first: 0, end: 0 },
  parsing: { start: 0, end: 0 },
  buffering: { start: 0, first: 0, end: 0 },
});

const refused = (code: number) =>
  Object.assign(new Error(`A piece of the video answered ${code}`), { code });

type Piece = {
  url: string;
  /** Known once the first part is here */
  size?: number;
  parts: ArrayBuffer[];
  /** How many parts were asked for, and how many are here */
  asked: number;
  here: number;
  data: Promise<ArrayBuffer>;
  resolve: (data: ArrayBuffer) => void;
  reject: (reason: unknown) => void;
  control: AbortController;
};

function newPiece(url: string): Piece {
  let settle!: Pick<Piece, 'resolve' | 'reject'>;
  const data = new Promise<ArrayBuffer>((resolve, reject) => {
    settle = { resolve, reject };
  });
  // One that isn't asked for yet may fail without anyone to tell.
  data.catch(() => undefined);
  return {
    url,
    parts: [],
    asked: 0,
    here: 0,
    data,
    ...settle,
    control: new AbortController(),
  };
}

function joined({ parts, size = 0 }: Piece) {
  const whole = new Uint8Array(size);
  parts.forEach((part, i) => whole.set(new Uint8Array(part), i * PART));
  return whole.buffer;
}

/** Also while its size, which comes right away, isn't known */
const hasMore = ({ asked, size }: Piece) =>
  size === undefined || asked * PART < size;

/**
 * hls.js asks for the pieces of a stream one after another, each over a single
 * connection. This brings them in parts over several, those needed first
 * before the others, for hosts that are slow but only by the connection.
 * `after` gives the pieces that follow one, in order. Give the `Loader` to
 * hls.js as its `fLoader`, and `stop` when done.
 */
export default function piecesAhead(after: (piece: Fragment) => Fragment[]) {
  /** In the order they are played */
  let wanted: Piece[] = [];
  let busy = 0;

  const drop = (piece: Piece, reason: unknown) => {
    wanted = wanted.filter((other) => other !== piece);
    piece.reject(reason);
    piece.control.abort();
  };

  const bring = async (piece: Piece) => {
    const { url, control } = piece;
    const at = piece.asked;
    piece.asked += 1;
    busy += 1;
    const from = at * PART;
    try {
      const res = await fetch(url, {
        headers: { range: `bytes=${from}-${from + PART - 1}` },
        signal: AbortSignal.any([control.signal, AbortSignal.timeout(TIMEOUT)]),
      });
      if (!res.ok) throw refused(res.status);
      const total = res.headers.get('content-range')?.split('/')[1];
      if (res.status !== 206 || !Number(total)) {
        // It doesn't do parts: this is all of it.
        if (at === 0) piece.resolve(await res.arrayBuffer());
        else throw refused(res.status);
        return;
      }
      piece.size = Number(total);
      // eslint-disable-next-line no-use-before-define
      fill();
      piece.parts[at] = await res.arrayBuffer();
      piece.here += 1;
      if (piece.here * PART >= piece.size) piece.resolve(joined(piece));
    } catch (error) {
      // It is asked for anew when its turn comes.
      drop(piece, error);
    } finally {
      busy -= 1;
      // eslint-disable-next-line no-use-before-define
      fill();
    }
  };

  const fill = () => {
    while (busy < CONNECTIONS) {
      const piece = wanted.find(hasMore);
      // Later ones would take the connections it needs, just after a jump.
      if (!piece || (piece.asked && piece.size === undefined)) return;
      bring(piece);
    }
  };

  const want = (urls: string[]) => {
    const before = wanted;
    wanted = urls.map(
      (url) => before.find((piece) => piece.url === url) ?? newPiece(url),
    );
    // After a jump the ones on their way are of no use any more.
    before
      .filter((piece) => !wanted.includes(piece))
      .forEach((piece) => drop(piece, new Error('Not needed any more')));
    fill();
  };

  class PieceLoader implements Loader<FragmentLoaderContext> {
    context: FragmentLoaderContext | null = null;

    stats = newStats();

    private callbacks: LoaderCallbacks<FragmentLoaderContext> | null = null;

    load(
      context: FragmentLoaderContext,
      _config: LoaderConfiguration,
      callbacks: LoaderCallbacks<FragmentLoaderContext>,
    ) {
      const { stats } = this;
      const { url, frag } = context;
      this.context = context;
      this.callbacks = callbacks;
      stats.loading.start = performance.now();

      want([
        url,
        ...after(frag)
          .slice(0, PIECES - 1)
          .map((piece) => piece.url),
      ]);
      this.deliver(wanted[0].data, context, callbacks);
    }

    private async deliver(
      data: Promise<ArrayBuffer>,
      context: FragmentLoaderContext,
      callbacks: LoaderCallbacks<FragmentLoaderContext>,
    ) {
      const { stats } = this;
      const { url } = context;
      try {
        const bytes = await data;
        // hls.js empties what it is given, so it can't be given twice.
        wanted = wanted.filter((piece) => piece.data !== data);
        if (this.callbacks !== callbacks) return;
        stats.loading.first = stats.loading.start;
        stats.loading.end = Math.max(
          performance.now(),
          stats.loading.start + 1,
        );
        stats.loaded = bytes.byteLength;
        stats.total = bytes.byteLength;
        callbacks.onSuccess(
          { url, data: bytes, code: 200 },
          stats,
          context,
          null,
        );
      } catch (error) {
        if (this.callbacks !== callbacks) return;
        const { code = 0, message } = error as Error & { code?: number };
        callbacks.onError({ code, text: message }, context, null, stats);
      }
    }

    abort() {
      const { callbacks, context, stats } = this;
      if (!callbacks || !context || stats.loading.end) return;
      // The piece itself goes on, as it is often asked for again right away.
      stats.aborted = true;
      this.callbacks = null;
      callbacks.onAbort?.(stats, context, null);
    }

    destroy() {
      this.callbacks = null;
      this.context = null;
    }
  }

  return { Loader: PieceLoader, stop: () => want([]) };
}
