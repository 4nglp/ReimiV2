import { Subtitle } from '../types';
import { load } from './load';

/**
 * Subtitles as AniZone has them: SubStation Alpha, with its styles and signs
 * put where they are in the picture, or plain SRT. What moves, fades or is
 * drawn stands still or is left out.
 */

export type Look = {
  font: string;
  /** In the script's own pixels, as every length here */
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  outlineColor: string;
  outline: number;
  spacing: number;
  /** A box behind the words instead of an outline */
  box: boolean;
};
export type Cue = {
  start: number;
  end: number;
  layer: number;
  /** As on a number pad: 2 is the middle of the bottom, 8 of the top */
  align: number;
  /** Where that point of it is, for signs */
  at?: { x: number; y: number };
  /**
   * SubStation Alpha's lines go from left to right, also in Arabic: a full stop
   * is written before the words there. Some styles leave it to the words.
   */
  dir: 'ltr' | 'auto';
  /** In degrees, against the clock */
  turn: number;
  /** Left, right, and from the edge it is at */
  margins: [number, number, number];
  parts: { text: string; look: Look }[];
};
export type Script = { width: number; height: number; cues: Cue[] };

type Style = {
  look: Look;
  align: number;
  margins: [number, number, number];
  turn: number;
  dir: Cue['dir'];
};

const plainLook: Look = {
  font: 'Arial',
  size: 20,
  bold: false,
  italic: false,
  underline: false,
  color: 'rgb(255 255 255 / 1)',
  outlineColor: 'rgb(0 0 0 / 1)',
  outline: 1.5,
  spacing: 0,
  box: false,
};

/** "&H7F0000FF" is blue, green and red after how transparent it is */
function colorOf(text: string, alpha?: number) {
  const digits = text.replace(/[&H]/gi, '').padStart(8, '0').slice(-8);
  const [a, b, g, r] = [0, 2, 4, 6].map(
    (at) => parseInt(digits.slice(at, at + 2), 16) || 0,
  );
  return `rgb(${r} ${g} ${b} / ${1 - (alpha ?? a) / 255})`;
}
const withAlpha = (color: string, alpha: number) =>
  color.replace(/\/.*$/, `/ ${1 - alpha / 255})`);
const alphaOf = (text: string) => parseInt(text.replace(/[&H]/gi, ''), 16) || 0;

/** "0:01:29.98" and "00:01:29,980" -> 89.98 */
const secondsOf = (time: string) =>
  time
    .trim()
    .replace(',', '.')
    .split(':')
    .reduce((sum, part) => sum * 60 + Number(part), 0);

/** The older \a counts differently. */
const fromOld = (n: number) => {
  if (n >= 9) return n - 5;
  return n >= 5 ? n + 2 : n;
};

/** What the tags in braces change: the words after them, or all of it */
function applyTags(tags: string, cue: Cue, now: Look, own: Look) {
  let look = now;
  let drawing = false;
  // \t(...) says what it turns into; it stays what it begins as.
  const still = tags.replace(/\\t\((?:[^()]|\([^()]*\))*\)/gi, '');
  const change = (part: Partial<Look>) => {
    look = { ...look, ...part };
  };
  const of = (n: string, or: number) => (n ? Number(n) : or);
  [...still.matchAll(/\\([1-4]?[a-z]+)(\([^)]*\)|[^\\]*)/gi)].forEach(
    ([, letters, rest]) => {
      // Names of fonts and styles follow the tag without a space.
      const [, tag, more = ''] = letters.match(/^(fn|r)(.+)$/) ?? [
        undefined,
        letters,
        '',
      ];
      const value = (more + rest).trim();
      const pair = value.match(/-?[\d.]+/g)?.map(Number) ?? [];
      switch (tag) {
        case 'fn':
          change({ font: value || plainLook.font });
          break;
        case 'fs':
          change({ size: of(value, own.size) });
          break;
        case 'fsp':
          change({ spacing: of(value, 0) });
          break;
        case 'b':
          change({ bold: value !== '0' });
          break;
        case 'i':
          change({ italic: value !== '0' });
          break;
        case 'u':
          change({ underline: value !== '0' });
          break;
        case 'bord':
          change({ outline: of(value, 0) });
          break;
        case 'c':
        case '1c':
          change({ color: colorOf(value, 0) });
          break;
        case '3c':
          change({ outlineColor: colorOf(value, 0) });
          break;
        case 'alpha':
          change({
            color: withAlpha(look.color, alphaOf(value)),
            outlineColor: withAlpha(look.outlineColor, alphaOf(value)),
          });
          break;
        case '1a':
          change({ color: withAlpha(look.color, alphaOf(value)) });
          break;
        case '3a':
          change({
            outlineColor: withAlpha(look.outlineColor, alphaOf(value)),
          });
          break;
        case 'an':
          cue.align = of(value, cue.align);
          break;
        case 'a':
          cue.align = fromOld(of(value, 2));
          break;
        case 'pos':
        case 'move':
          if (pair.length > 1) cue.at = { x: pair[0], y: pair[1] };
          break;
        case 'fr':
        case 'frz':
          cue.turn = of(value, 0);
          break;
        case 'p':
          drawing = Number(value) > 0;
          break;
        case 'r':
          look = own;
          break;
        default:
      }
    },
  );
  return { look, drawing };
}

const unescape = (text: string) =>
  text.replace(/\\N/g, '\n').replace(/\\n/g, ' ').replace(/\\h/g, '\u00a0');

function readCue(cue: Cue, text: string, style: Style): Cue | null {
  let { look } = style;
  let drawing = false;
  text.split(/(\{[^}]*\})/).forEach((piece) => {
    if (/^\{.*\}$/s.test(piece)) {
      const now = applyTags(piece.slice(1, -1), cue, look, style.look);
      look = now.look;
      if (/\\p\d/.test(piece)) drawing = now.drawing;
    } else if (piece && !drawing) {
      cue.parts.push({ text: unescape(piece), look });
    }
  });
  return cue.parts.some((part) => part.text.trim()) ? cue : null;
}

/** The names of the columns are given first; the last one may have commas. */
function columns(names: string[], line: string) {
  const values = line.split(',');
  const last = names.length - 1;
  return Object.fromEntries(
    names.map((name, i) => [
      name,
      i === last ? values.slice(last).join(',') : (values[i] ?? '').trim(),
    ]),
  );
}

export function parseAss(text: string): Script {
  const size = { width: 384, height: 288 };
  const styles = new Map<string, Style>();
  const cues: Cue[] = [];
  let names: string[] = [];
  const fallback: Style = {
    look: plainLook,
    align: 2,
    margins: [10, 10, 10],
    turn: 0,
    dir: 'ltr',
  };

  text.split(/\r?\n/).forEach((line) => {
    const [, key, value = ''] = line.match(/^([\w ]+?)\s*:\s?(.*)$/) ?? [];
    if (key === 'PlayResX') size.width = Number(value) || size.width;
    else if (key === 'PlayResY') size.height = Number(value) || size.height;
    else if (key === 'Format') {
      names = value.split(',').map((name) => name.trim().toLowerCase());
    } else if (key === 'Style') {
      const at = columns(names, value);
      const on = (name: string) => Number(at[name]) !== 0;
      styles.set(at.name.replace(/^\*/, ''), {
        align: Number(at.alignment) || 2,
        margins: [
          Number(at.marginl) || 0,
          Number(at.marginr) || 0,
          Number(at.marginv) || 0,
        ],
        turn: Number(at.angle) || 0,
        dir: Number(at.encoding) === -1 ? 'auto' : 'ltr',
        look: {
          font: at.fontname.replace(/^@/, ''),
          size: Number(at.fontsize) || plainLook.size,
          bold: on('bold'),
          italic: on('italic'),
          underline: on('underline'),
          color: colorOf(at.primarycolour),
          outlineColor: colorOf(at.outlinecolour),
          outline: Number(at.outline) || 0,
          spacing: Number(at.spacing) || 0,
          box: at.borderstyle === '3',
        },
      });
    } else if (key === 'Dialogue') {
      const at = columns(names, value);
      const style =
        styles.get(at.style.replace(/^\*/, '')) ??
        styles.get('Default') ??
        fallback;
      const cue = readCue(
        {
          start: secondsOf(at.start),
          end: secondsOf(at.end),
          layer: Number(at.layer) || 0,
          align: style.align,
          turn: style.turn,
          dir: style.dir,
          margins: [
            Number(at.marginl) || style.margins[0],
            Number(at.marginr) || style.margins[1],
            Number(at.marginv) || style.margins[2],
          ],
          parts: [],
        },
        at.text,
        style,
      );
      if (cue) cues.push(cue);
    }
  });
  return { ...size, cues: cues.sort((a, b) => a.start - b.start) };
}

const TIMES = /^((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)/;

/** SRT, and WebVTT, which is nearly the same */
export function parseSrt(text: string): Script {
  const style: Style = {
    look: { ...plainLook, size: 64, outline: 3.5 },
    align: 2,
    margins: [120, 120, 54],
    turn: 0,
    dir: 'auto',
  };
  const cues = text.split(/\r?\n\s*\r?\n/).flatMap((block) => {
    const lines = block.trim().split(/\r?\n/);
    const at = lines.findIndex((line) => TIMES.test(line));
    if (at < 0) return [];
    const [, start, end] = lines[at].match(TIMES)!;
    const words = lines
      .slice(at + 1)
      .join('\\N')
      .replace(/<(\/?)([ibu])>/gi, (_, off, tag) =>
        off ? `{\\${tag}0}` : `{\\${tag}1}`,
      )
      .replace(/<[^>]*>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
    const cue = readCue(
      {
        start: secondsOf(start),
        end: secondsOf(end),
        layer: 0,
        align: style.align,
        turn: 0,
        dir: style.dir,
        margins: style.margins,
        parts: [],
      },
      words,
      style,
    );
    return cue ? [cue] : [];
  });
  return { width: 1920, height: 1080, cues };
}

export const getScript = (url: string): Promise<Script> =>
  load(`subtitles:${url}`, async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Subtitles answered ${res.status}`);
    const text = await res.text();
    return /^\s*\[Script Info\]/im.test(text) ? parseAss(text) : parseSrt(text);
  });

/* Choosing one */

export type Track = Pick<Subtitle, 'name' | 'language'> &
  Partial<Pick<Subtitle, 'signs'>>;
/** What was chosen last. Without a name, any in that language. */
export type Wanted = { language: string; name: string };

const baseOf = (language: string) => language.split('-')[0].toLowerCase();

/** For those who can't hear it, or with more left in Japanese */
const SPECIAL = /\b(?:CC|SDH)\b|honorific|comment/i;

/**
 * The one like what was chosen last, as every anime has others: by its name,
 * then the plainest in that language, then one in `other`.
 */
export function pickTrack<T extends Track>(
  tracks: T[],
  { language, name }: Wanted,
  other: string,
): T | undefined {
  const inLanguage = (wanted: string) => {
    const same = tracks.filter((track) => track.language === wanted);
    const near = same.length
      ? same
      : tracks.filter((track) => baseOf(track.language) === baseOf(wanted));
    const whole = near.filter(({ signs }) => !signs);
    return whole.find((track) => !SPECIAL.test(track.name)) ?? whole[0];
  };
  return (
    tracks.find(
      (track) => !!name && track.name === name && track.language === language,
    ) ??
    inLanguage(language) ??
    inLanguage(other)
  );
}

const languages = new Intl.DisplayNames(['en'], { type: 'language' });

/** "ja" -> "Japanese" */
export function languageOf(code: string) {
  try {
    return languages.of(code) ?? code;
  } catch {
    return code;
  }
}
