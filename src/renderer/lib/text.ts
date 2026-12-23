export function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const ordinal =
  '(ال)?(أول|اول|ثاني|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر|حادي|واحد|عشر|عشرون|ثلاثون|أربعون|اربعون|خمسون|ستون|سبعون|ثمانون|تسعون|مئة|مائة)';
/** "الفصل الرابع" only spells out the number in front of it. */
const spelledNumber = new RegExp(`^الفصل(\\s+(و\\s*)?${ordinal})+[.\\s]*$`);

/** "1202 - أريد أن أعيش." -> number and name */
export function splitChapterTitle(title: string): {
  number: string;
  name?: string;
} {
  const plain = title
    .replace(/^(الفصل|chapter)\s*(?=\d)/i, '')
    .replace(/^([\d.]+)\s*chapter\b/i, '$1');
  const match = plain.match(/^(\S+)\s+[-–:]\s+(.+)$/);
  if (!match) return { number: plain };
  const name = spelledNumber.test(match[2]) ? undefined : match[2];
  return { number: match[1], name };
}

/** "1202" -> "Chapter 1202"; titles that are already words stay as they are */
export function chapterLabel(title: string) {
  const { number } = splitChapterTitle(title);
  return /^\d/.test(number) ? `Chapter ${number}` : number;
}

/** "ch. 12" -> "12" */
export const chapterSearchTerm = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/^(chapter|ch\.?)\s*/, '');

/** Exact number first, then numbers starting with it, then names */
export function findChapters<T extends { number: string; name?: string }>(
  rows: T[],
  wanted: string,
) {
  const rank = ({ number, name }: T) => {
    if (number === wanted) return 0;
    if (number.startsWith(wanted)) return 1;
    return name?.toLowerCase().includes(wanted) ? 2 : 3;
  };
  return rows
    .map((row) => ({ row, rank: rank(row) }))
    .filter((match) => match.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map((match) => match.row);
}

export const episodeLabel = (title: string) =>
  title
    .replace(/^الحلقة\s*(?=\d)/, 'Episode ')
    .replace(/والاخيرة|والأخيرة/, '(final)')
    .replace(/[-–\s]*فلر/, ' (filler)');

/** "Bleach الموسم 2" -> "Bleach Season 2"; the first goes without saying */
export const seasonTitle = (title: string) =>
  title.replace(/الموسم\s*(?=\d)/, 'Season ').replace(/\s+Season 1$/i, '');

/** "الموسم 2" -> "Season 2"; other Arabic is left out */
export const englishSeason = (season: string) => {
  const text = season.replace(/^الموسم\s*(?=\d)/, 'Season ');
  return /[\u0600-\u06ff]/.test(text) ? '' : text;
};

const count = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

export const countChapters = (n: number) => count(n, 'chapter', 'chapters');
export const countEpisodes = (n: number) => count(n, 'episode', 'episodes');
export const countSeries = (n: number) => count(n, 'title', 'titles');
export const countResults = (n: number) => count(n, 'result', 'results');
