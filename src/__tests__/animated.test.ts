/** @jest-environment node */
import shrinkAnimated, { pickFrames, toAvif } from '../renderer/lib/animated';

const sample = (length: number, key = false) => ({
  data: new Uint8Array(length).fill(length),
  duration: 50,
  key,
});

/** Where each box begins, down to those with others inside */
function boxes(file: Uint8Array, start = 0, end = file.length) {
  const view = new DataView(file.buffer, file.byteOffset);
  const found: Record<string, { at: number; end: number }> = {};
  for (let at = start; at < end; ) {
    const size = view.getUint32(at);
    const name = String.fromCharCode(...file.slice(at + 4, at + 8));
    expect(size).toBeGreaterThanOrEqual(8);
    expect(at + size).toBeLessThanOrEqual(end);
    found[name] = { at, end: at + size };
    if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(name)) {
      Object.assign(found, boxes(file, at + 8, at + size));
    }
    at += size;
  }
  return found;
}

test('the file says where its frames are, how large and how long', () => {
  const file = toAvif([sample(300, true), sample(20), sample(7)], 288, 200);
  const view = new DataView(file.buffer);
  const all = boxes(file);
  expect(Object.keys(all).slice(0, 2)).toEqual(['ftyp', 'moov']);
  // The first frame is right after the last box's name.
  const first = view.getUint32(all.stco.at + 16);
  expect(first).toBe(all.mdat.at + 8);
  expect(file[first]).toBe(300 % 256);
  expect(all.mdat.end - first).toBe(327);
  expect(view.getUint32(all.stsz.at + 16)).toBe(3);
  expect([20, 24, 28].map((at) => view.getUint32(all.stsz.at + at))).toEqual([
    300, 20, 7,
  ]);
  expect(view.getUint32(all.mvhd.at + 24)).toBe(150);
  // Only the first can be shown without the others.
  expect(view.getUint32(all.stss.at + 12)).toBe(1);
  expect(view.getUint32(all.stss.at + 16)).toBe(1);
});

test('at most 20 frames a second, and 15 seconds', () => {
  const fast = pickFrames(Array(100).fill(20));
  expect(fast.length).toBeLessThanOrEqual(40);
  expect(fast.reduce((sum, { duration }) => sum + duration, 0)).toBe(2000);
  expect(pickFrames([100, 500, 40])).toEqual([
    { index: 0, duration: 100 },
    { index: 1, duration: 500 },
    { index: 2, duration: 40 },
  ]);
  const long = pickFrames(Array(400).fill(100));
  expect(long.reduce((sum, { duration }) => sum + duration, 0)).toBe(15_000);
});

test('without a decoder every picture is a still one', async () => {
  const file = new Blob(['GIF89a'], { type: 'image/gif' });
  expect(await shrinkAnimated(file, 10, 10, 1000)).toBeNull();
});
