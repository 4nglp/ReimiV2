/*
 * A novel's chapters come as plain text, each from its own translator: with
 * the title on top or without, with lines of ornaments between scenes, and
 * some with the whole chapter many times over.
 */

/** Stands for a line of ornaments, which is a pause between two scenes */
export const PAUSE = '* * *';
/** Longer paragraphs are whole chapters without a single break */
const LONG = 2500;
const PIECE = 600;
/** This many paragraphs alike in a row are a repetition, not a coincidence */
const ALIKE = 3;
const MAX_TITLE = 120;

const ornament = (line: string) =>
  /^[^\p{L}\p{N}]+$/u.test(line) &&
  /[*=_~\-–—─━═▬┈※⊷⊶◈◆❃#•]/.test(line) &&
  // “-” is someone saying nothing.
  !/["“”«»「」『』‘’()….!?؟]/.test(line);

/** Left by the sites the text was taken from */
const leftover = (line: string) => /^محتوى الفصل محمي\.?$/.test(line);

/** "الفصل 97: name", "97 – name", "Chapter 97" -> its name, or '' without one */
function headingName(line: string): string | undefined {
  if (line.length > MAX_TITLE) return undefined;
  const plain = line.match(
    /^(?:ا?لفصل|فصل|chapter)\s*\d[\d.]*(?!\S*[\p{L}])[\s:.·–—-]*(.*)$/iu,
  );
  const numbered = line.match(/^\d[\d.]*(?:\s*[:–—-]\s*(\S.*))?$/);
  const found = plain ?? numbered;
  if (!found) return undefined;
  const name = found[1] ?? '';
  // "Chapter 429: 429 : name"
  return (/^\d/.test(name) && headingName(name)) || name.trim();
}

/** Only where the beginning comes again, so refrains are left alone */
function withoutRepeats(lines: string[]) {
  const same = (a: number, b: number) =>
    lines[b] !== undefined && lines[a] === lines[b];
  const run = (a: number, b: number) => {
    let length = 0;
    while (same(a + length, b + length)) length += 1;
    return length;
  };
  // The very first line may be a heading that isn't repeated.
  const repeats = lines.some(
    (_, i) => i > ALIKE && (run(0, i) > ALIKE || run(1, i) > ALIKE),
  );
  if (!repeats) return lines;

  const places = new Map<string, number[]>();
  const kept: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const at = i;
    const length = Math.max(
      0,
      ...(places.get(lines[at]) ?? []).map((before) =>
        // Not into itself
        Math.min(run(before, at), at - before),
      ),
    );
    const skipped = length >= ALIKE ? length : 0;
    if (!skipped) {
      kept.push(lines[at]);
      places.set(lines[at], [...(places.get(lines[at]) ?? []), at]);
    }
    i += skipped || 1;
  }
  return kept;
}

/** At the ends of its sentences */
function inPieces(paragraph: string) {
  if (paragraph.length < LONG) return [paragraph];
  const pieces = [''];
  (paragraph.match(/[^.!؟?…]+(?:[.!؟?…]+["”»]?\s*|$)/g) ?? [paragraph]).forEach(
    (sentence) => {
      if (pieces[pieces.length - 1].length > PIECE) pieces.push('');
      pieces[pieces.length - 1] += sentence;
    },
  );
  return pieces.map((piece) => piece.trim()).filter(Boolean);
}

/** The paragraphs of a chapter, and its name if the text begins with it */
export function readable(content: string): { name?: string; text: string[] } {
  const lines = content
    .split('\n')
    .map((line) =>
      line
        .replace(/[\u200b\u200e\u200f\ufeff]/g, '')
        .replace(/\*\*(?=[^\s*])([^*]+)\*\*/g, '$1')
        .trim(),
    )
    .filter((line) => line && !leftover(line));

  const text = withoutRepeats(lines);
  let name = '';
  while (text.length > 1) {
    const heading = headingName(text[0]);
    if (heading === undefined && !ornament(text[0])) break;
    if (heading && !name) name = heading;
    text.shift();
  }
  // Its name again, on a line of its own
  if (name && text.length > 1 && text[0] === name) text.shift();

  const paragraphs = text
    .flatMap(inPieces)
    .map((line) => (ornament(line) ? PAUSE : line))
    .filter((line, i, all) => line !== PAUSE || all[i - 1] !== PAUSE);
  while (paragraphs[paragraphs.length - 1] === PAUSE) paragraphs.pop();
  return { name: name || undefined, text: paragraphs };
}

/*
 * Text that was taken out of a PDF: the words of each line come backwards, and
 * "لا" is turned around, so "الأحياء" is written "األحياء". No Arabic word
 * begins like that. Where the lines ended is lost, so it can't be put right.
 */
const TURNED = /^[وفبكل]{0,2}ا[اأإآ]ل/;
/** One can be a slip of the pen. */
const FEW = 5;
const SHARE = 0.01;

export function isScrambled(text: string[]) {
  const words = text.flatMap((line) => line.match(/[\u0600-\u06ff]+/g) ?? []);
  const turned = words.filter((word) => TURNED.test(word)).length;
  return turned >= FEW && turned >= words.length * SHARE;
}

/** Lines in Latin letters only are read from the left */
export const directionOf = (paragraph: string): 'ltr' | 'rtl' =>
  /[A-Za-z]/.test(paragraph) && !/[\u0600-\u06ff]/.test(paragraph)
    ? 'ltr'
    : 'rtl';

/** Of a whole chapter: one in Arabic can have a few lines in English. */
export function directionOfAll(text: string[]) {
  const words = text.filter((line) => /\p{L}/u.test(line));
  const fromLeft = words.filter((line) => directionOf(line) === 'ltr').length;
  return fromLeft > words.length / 2 ? 'ltr' : 'rtl';
}

/** A line without any letters goes with the others. */
export const directionIn = (all: 'ltr' | 'rtl', paragraph: string) =>
  /\p{L}/u.test(paragraph) ? directionOf(paragraph) : all;

const BLOCKS = 'p, div, h1, h2, h3, h4, h5, h6, li, tr, blockquote, hr';

/** A line for each paragraph, however it was written */
export function linesOf(content: Element) {
  content
    .querySelectorAll('script, style, iframe, template, .dlpdf')
    .forEach((el) => el.remove());
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { currentNode: node } = walker;
    node.nodeValue = (node.nodeValue ?? '').replace(/\s+/g, ' ');
  }
  content.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
  content.querySelectorAll(BLOCKS).forEach((el) => {
    el.before('\n');
    el.after('\n');
  });
  return content.textContent ?? '';
}
