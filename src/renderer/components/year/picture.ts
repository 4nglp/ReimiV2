import { sourcesOf } from '../../lib/pictures';
import { timeText } from '../../lib/stats';
import { YEAR, Year } from '../../lib/year';

/* The year on one picture, to keep or to send to someone */

const WIDTH = 1080;
const HEIGHT = 1350;
const EDGE = 72;
const GAP = 24;
const FONT = 'Poppins, Cairo, sans-serif';
const INK = '#fff';
const MUTED = '#9b9b9b';

/** The first of its addresses that answers; `null` if none does */
async function pictureOf(cover: string) {
  const load = async ([
    url,
    ...rest
  ]: string[]): Promise<ImageBitmap | null> => {
    if (!url) return null;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(`${response.status}`);
      return await createImageBitmap(await response.blob());
    } catch {
      return load(rest);
    }
  };
  return load(sourcesOf(cover));
}

function fitted(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  let short = text;
  while (short && ctx.measureText(`${short}…`).width > width) {
    short = short.slice(0, -1);
  }
  return `${short.trim()}…`;
}

/** The logo's parts, as in `assets/logo` */
const LOGO = [
  'M296 232h132v560H296z',
  'M456 232h120a171 171 0 0 1 0 342H456zM532 318v170l146-85z',
  'M456 602h142l146 190H602z',
];

const count = (n: number, unit: string) =>
  `${n.toLocaleString('en')} ${unit}${n === 1 ? '' : 's'}`;

export default async function drawYear(
  year: Year,
  genre: string | undefined,
  /** One that was chosen here, never that of the Google account */
  name: string | undefined,
): Promise<Blob> {
  const { anime, manga, novels, minutes } = year;
  const read = manga.parts + novels.parts;
  const covers = [
    ...anime.most.slice(0, 1),
    ...(manga.most.length ? manga : novels).most.slice(0, 1),
    ...anime.most.slice(1),
    ...manga.most.slice(1),
    ...novels.most,
  ]
    .filter((item, i, all) => all.indexOf(item) === i)
    .slice(0, 5);
  const [pictures] = await Promise.all([
    Promise.all(covers.map(({ coverURL }) => pictureOf(coverURL))),
    document.fonts.load(`700 80px Poppins`),
    document.fonts.load(`500 40px Poppins`),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    { weight = 700, color = INK, width = WIDTH - EDGE * 2 } = {},
  ) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.fillText(fitted(ctx, text, width), x, y);
  };

  const place = (i: number, x: number, y: number, w: number, h: number) => {
    const picture = pictures[i];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.clip();
    ctx.fillStyle = '#222';
    ctx.fillRect(x, y, w, h);
    if (picture) {
      const scale = Math.max(w / picture.width, h / picture.height);
      const [pw, ph] = [picture.width * scale, picture.height * scale];
      ctx.drawImage(picture, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph);
    } else {
      write(covers[i].title, x + 14, y + h / 2, 24, {
        weight: 500,
        color: MUTED,
        width: w - 28,
      });
    }
    ctx.restore();
  };

  write(name ? `${name}’s` : 'My', EDGE, 128, 44, {
    weight: 500,
    color: MUTED,
  });
  write(String(YEAR), EDGE - 8, 268, 168);

  // Two large ones, then the others under each other beside them
  const top = 336;
  const [first, second, ...rest] = covers;
  const small = rest.length;
  const wide = WIDTH - EDGE * 2;
  let large = 440;
  if (second) large = small ? 366 : (wide - GAP) / 2;
  const tall = Math.min(large * 1.5, 549);
  if (first) place(0, EDGE, top, large, tall);
  if (second) place(1, EDGE + large + GAP, top, large, tall);
  if (small) {
    const left = EDGE + (large + GAP) * 2;
    const h = (tall - GAP * (small - 1)) / small;
    rest.forEach((_, i) =>
      place(i + 2, left, top + (h + GAP) * i, WIDTH - EDGE - left, h),
    );
  }

  const facts = [
    { label: 'Watched', value: minutes ? timeText(minutes) : '' },
    { label: 'Anime', value: anime.parts && count(anime.parts, 'episode') },
    { label: 'Read', value: read && count(read, 'chapter') },
    { label: 'Most of all', value: genre },
  ].filter(({ value }) => value);
  facts.forEach(({ label, value }, i) => {
    const x = EDGE + (i % 2) * ((wide + GAP) / 2);
    const y = top + tall + 84 + Math.floor(i / 2) * 130;
    write(label, x, y, 30, { weight: 500, color: MUTED });
    write(String(value), x, y + 56, 48, { width: (wide - GAP) / 2 });
  });

  ctx.save();
  ctx.translate(EDGE - 14, HEIGHT - 128);
  ctx.scale(0.074, 0.074);
  ctx.translate(-296 + 180, -232);
  ctx.fillStyle = INK;
  LOGO.forEach((path) => ctx.fill(new Path2D(path), 'evenodd'));
  ctx.restore();
  write('Reimi', EDGE + 52, HEIGHT - 94, 34);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('It couldn’t be drawn')),
      'image/png',
    );
  });
}
