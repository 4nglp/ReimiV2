/**
 * Makes a GIF, or another picture that moves, small enough for a profile: as
 * AVIF, which keeps only what changes from one frame to the next.
 */

/** Where one is longer, only the beginning is taken. */
const MAX_SECONDS = 15;
const MAX_RATE = 20;
/** What shows through a transparent one: `surface` in `App.css` */
const BEHIND = '#161616';
/** Units in a second, in the file */
const SCALE = 1000;

/* The file: boxes in each other, each with its length and a name. */

const u8 = (...values: number[]) => new Uint8Array(values);
const u16 = (value: number) => u8(Math.floor(value / 256) % 256, value % 256);
const u32 = (value: number) =>
  u8(...[24, 16, 8, 0].map((by) => Math.floor(value / 2 ** by) % 256));
const text = (value: string) => new TextEncoder().encode(value);
const zeros = (count: number) => new Uint8Array(count);

function join(parts: Uint8Array[]) {
  const all = new Uint8Array(parts.reduce((sum, one) => sum + one.length, 0));
  let at = 0;
  parts.forEach((one) => {
    all.set(one, at);
    at += one.length;
  });
  return all;
}

const box = (name: string, ...parts: Uint8Array[]) => {
  const inside = join(parts);
  return join([u32(inside.length + 8), text(name), inside]);
};
/** Most begin with a version and flags. */
const full = (name: string, flags: number, ...parts: Uint8Array[]) =>
  box(name, u32(flags), ...parts);

const MATRIX = join(
  [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map((one) => u32(one)),
);

export type Sample = { data: Uint8Array; duration: number; key: boolean };

/** Puts encoded frames into an AVIF that plays over and over */
export function toAvif(samples: Sample[], width: number, height: number) {
  const length = samples.reduce((sum, { duration }) => sum + duration, 0);
  const keys = samples.flatMap(({ key }, i) => (key ? [i + 1] : []));
  const head = box(
    'ftyp',
    text('avis'),
    u32(0),
    text('avis'),
    text('msf1'),
    text('miaf'),
    text('MA1B'),
  );
  const movie = (start: number) => {
    const entry = box(
      'av01',
      zeros(6),
      u16(1),
      zeros(16),
      u16(width),
      u16(height),
      u32(0x480000),
      u32(0x480000),
      u32(0),
      u16(1),
      zeros(32),
      u16(24),
      u16(0xffff),
      // Main profile, 8 bits, 4:2:0; the rest is in the first frame.
      box('av1C', u8(0x81, 0x08, 0x0c, 0)),
      box('colr', text('nclx'), u16(1), u16(13), u16(1), u8(0)),
    );
    const table = box(
      'stbl',
      full('stsd', 0, u32(1), entry),
      full(
        'stts',
        0,
        u32(samples.length),
        ...samples.flatMap(({ duration }) => [u32(1), u32(duration)]),
      ),
      full('stsc', 0, u32(1), u32(1), u32(samples.length), u32(1)),
      full(
        'stsz',
        0,
        u32(0),
        u32(samples.length),
        ...samples.map(({ data }) => u32(data.length)),
      ),
      full('stco', 0, u32(1), u32(start)),
      full('stss', 0, u32(keys.length), ...keys.map(u32)),
    );
    return box(
      'moov',
      full(
        'mvhd',
        0,
        zeros(8),
        u32(SCALE),
        u32(length),
        u32(0x10000),
        u16(0x100),
        zeros(10),
        MATRIX,
        zeros(24),
        u32(2),
      ),
      box(
        'trak',
        full(
          'tkhd',
          3,
          zeros(8),
          u32(1),
          zeros(4),
          u32(length),
          zeros(16),
          MATRIX,
          u32(width * 0x10000),
          u32(height * 0x10000),
        ),
        box(
          'mdia',
          full('mdhd', 0, zeros(8), u32(SCALE), u32(length), u32(0x55c40000)),
          full('hdlr', 0, u32(0), text('pict'), zeros(13)),
          box(
            'minf',
            full('vmhd', 1, zeros(8)),
            box('dinf', full('dref', 0, u32(1), full('url ', 1))),
            table,
          ),
        ),
      ),
    );
  };
  // It is as long whatever address it holds.
  const start = head.length + movie(0).length + 8;
  return join([
    head,
    movie(start),
    box('mdat', ...samples.map(({ data }) => data)),
  ]);
}

/** Which frames are kept, and how long each stays, in thousandths */
export function pickFrames(durations: number[]) {
  const picked: { index: number; duration: number }[] = [];
  let at = 0;
  let shownAt = -Infinity;
  durations.some((duration, index) => {
    if (at >= MAX_SECONDS * 1000) return true;
    if (at - shownAt >= 1000 / MAX_RATE - 1) {
      picked.push({ index, duration });
      shownAt = at;
    } else picked[picked.length - 1].duration += duration;
    at += duration;
    return false;
  });
  return picked;
}

/** `null` when it doesn't move */
async function open(file: Blob) {
  if (typeof ImageDecoder === 'undefined' || !file.type) return null;
  if (!(await ImageDecoder.isTypeSupported(file.type))) return null;
  const decoder = new ImageDecoder({
    data: await file.arrayBuffer(),
    type: file.type,
  });
  // In this order, or the last frames wouldn't be counted yet.
  await decoder.completed;
  await decoder.tracks.ready;
  const { selectedTrack } = decoder.tracks;
  if (selectedTrack?.animated && selectedTrack.frameCount > 1) return decoder;
  decoder.close();
  return null;
}

/**
 * Cut to fit `width` and `height` from its middle, in at most `most` bytes;
 * `null` for one that doesn't move.
 */
export default async function shrinkAnimated(
  file: Blob,
  width: number,
  height: number,
  most: number,
): Promise<Blob | null> {
  const decoder = await open(file);
  if (!decoder) return null;
  const count = decoder.tracks.selectedTrack!.frameCount;
  const durations: number[] = [];
  const frames: ImageBitmap[] = [];
  /* eslint-disable no-await-in-loop */
  try {
    let picked: ReturnType<typeof pickFrames> = [];
    let size = { width: 0, height: 0 };
    for (let index = 0; index < count; index += 1) {
      const { image } = await decoder.decode({ frameIndex: index });
      // Browsers take less than 20 for 100 as well.
      const wait = (image.duration ?? 0) / 1000;
      durations.push(Math.round(wait > 10 ? wait : 100));
      picked = pickFrames(durations);
      if (picked.at(-1)?.index === index) {
        const wide = image.displayWidth;
        const high = image.displayHeight;
        const cut = {
          width: Math.min(wide, (high * width) / height),
          height: Math.min(high, (wide * height) / width),
        };
        const scale = Math.min(1, width / cut.width);
        // The encoder takes even numbers only.
        const even = (value: number) =>
          Math.max(16, Math.round((value * scale) / 2) * 2);
        size = { width: even(cut.width), height: even(cut.height) };
        const canvas = new OffscreenCanvas(size.width, size.height);
        const context = canvas.getContext('2d')!;
        context.imageSmoothingQuality = 'high';
        context.fillStyle = BEHIND;
        context.fillRect(0, 0, size.width, size.height);
        context.drawImage(
          image,
          (wide - cut.width) / 2,
          (high - cut.height) / 2,
          cut.width,
          cut.height,
          0,
          0,
          size.width,
          size.height,
        );
        frames.push(canvas.transferToImageBitmap());
      }
      image.close();
      if (durations.reduce((sum, one) => sum + one, 0) >= MAX_SECONDS * 1000) {
        break;
      }
    }

    const seconds =
      picked.reduce((sum, { duration }) => sum + duration, 0) / 1000;
    let bitrate = Math.min(2_500_000, (most * 8 * 0.85) / seconds);
    for (let turn = 0; turn < 5; turn += 1) {
      const samples: Sample[] = [];
      let problem: Error | undefined;
      const encoder = new VideoEncoder({
        output: (chunk) => {
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          samples.push({
            data,
            duration: picked[samples.length].duration,
            key: chunk.type === 'key',
          });
        },
        error: (error) => {
          problem = error;
        },
      });
      encoder.configure({
        codec: 'av01.0.08M.08',
        ...size,
        bitrate: Math.round(bitrate),
        framerate: frames.length / seconds,
        latencyMode: 'quality',
      });
      let at = 0;
      frames.forEach((frame, i) => {
        const shown = new VideoFrame(frame, {
          timestamp: at * 1000,
          duration: picked[i].duration * 1000,
        });
        encoder.encode(shown, { keyFrame: i === 0 });
        shown.close();
        at += picked[i].duration;
      });
      await encoder.flush();
      encoder.close();
      if (problem) throw problem;
      const made = toAvif(samples, size.width, size.height);
      if (made.length <= most) return new Blob([made], { type: 'image/avif' });
      bitrate *= Math.min(0.8, (most / made.length) * 0.85);
    }
    throw new Error('Too large');
  } finally {
    frames.forEach((frame) => frame.close());
    decoder.close();
  }
  /* eslint-enable no-await-in-loop */
}
