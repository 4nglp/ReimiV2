/*
 * Each host turns the address of its embed page into a video file the player
 * can open. The files expire, so ask again instead of keeping them.
 */

async function page(url: string) {
  const res = await fetch(url);
  return new DOMParser().parseFromString(await res.text(), 'text/html');
}

/** Ends the address of a video whose host is slow, but only by the connection */
export const IN_PARALLEL = '#in-parallel';

/** Its connections give 2.5 to 15 Mbit/s, sometimes less than a video takes */
export async function mp4uploadVideo(embedURL: string): Promise<string> {
  const doc = await page(embedURL);
  const src = doc
    .querySelector('video[src], video source[src]')
    ?.getAttribute('src');
  if (!src) throw new Error('No video on the Mp4upload page');
  return src + IN_PARALLEL;
}

/**
 * ok.ru has each video as a file and as a stream. The file comes at no more
 * than about 2 Mbit/s, too slow for 1080p, and so does one piece of the
 * stream; several of them at once are fast enough.
 */
export async function okVideo(embedURL: string): Promise<string> {
  const doc = await page(embedURL);
  const options = doc.querySelector('[data-options*="flashvars"]');
  const { flashvars } = JSON.parse(
    options?.getAttribute('data-options') ?? '{"flashvars":{}}',
  );
  const metadata =
    typeof flashvars.metadata === 'string'
      ? JSON.parse(flashvars.metadata)
      : flashvars.metadata;
  if (metadata?.ondemandHls) return metadata.ondemandHls + IN_PARALLEL;
  // From the smallest to the largest
  const src = metadata?.videos?.at(-1)?.url;
  if (!src) throw new Error('No video on the ok.ru page');
  return src + IN_PARALLEL;
}

/** A stream (`.m3u8`), which `components/player/Video` plays */
export async function vidmolyVideo(embedURL: string): Promise<string> {
  const res = await fetch(embedURL);
  const src = (await res.text()).match(
    /https?:[^"'<>\\\s]+\.m3u8[^"'<>\\\s]*/,
  )?.[0];
  if (!src) throw new Error('No video on the Vidmoly page');
  return src;
}

/**
 * Some pages spell their player's settings as numbered words, with the list of
 * words at the end: "0 1" and "file|url" is "file url".
 */
function unpacked(html: string) {
  const digits =
    '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const blocks = /\}\('([\s\S]*?)',(\d+),(\d+),'([\s\S]*?)'\.split\('\|'\)/g;
  return [...html.matchAll(blocks)]
    .map(([, text, base, , list]) => {
      const words = list.split('|');
      const valueOf = (word: string) =>
        [...word].reduce(
          (sum, digit) => sum * Number(base) + digits.indexOf(digit),
          0,
        );
      return text.replace(/\b\w+\b/g, (word) => words[valueOf(word)] || word);
    })
    .join('\n');
}

/** A stream too */
export async function lulustreamVideo(embedURL: string): Promise<string> {
  const res = await fetch(embedURL);
  const src = unpacked(await res.text()).match(
    /https?:[^"'\\\s]+\.m3u8[^"'\\\s]*/,
  )?.[0];
  if (!src) throw new Error('No video on the Lulustream page');
  return src;
}

/**
 * Mega's files are encrypted, so only its own player can open them. This
 * returns that player's address once Mega confirms the file still exists.
 */
export async function megaPlayer(embedURL: string): Promise<string> {
  const id = embedURL.match(/(?:#!|embed\/)([\w-]{8})(?![\w-])/)?.[1];
  if (!id) throw new Error('Not a Mega file');
  const res = await fetch('https://g.api.mega.co.nz/cs', {
    method: 'POST',
    body: JSON.stringify([{ a: 'g', p: id }]),
  });
  const [file] = [await res.json()].flat();
  // A number is an error code: the file or its owner's account is gone
  if (typeof file !== 'object') throw new Error(`Mega file is gone (${file})`);
  return embedURL;
}
