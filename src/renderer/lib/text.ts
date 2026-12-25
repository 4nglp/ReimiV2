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
    .replace(/[-–\s]*فلر/, ' (filler)')
    // Some come with their name in Arabic: "Episode 1: ريومين سوكونا"
    .replace(/^(Episode \d+(?:\.\d+)?)\s*[:–-]\s*[^A-Za-z(]*(?=\(|$)/, '$1 ')
    .trim();

/** "Episode 1088.5" -> "1088.5"; specials are numbered on their own */
export const episodeNumber = (title: string) =>
  /^(?:Special|OVA)/.test(title)
    ? ''
    : (title.match(/\d+(?:\.\d+)?/)?.[0] ?? '');

/** "Bleach الموسم 2" -> "Bleach Season 2"; the first goes without saying */
export const seasonTitle = (title: string) =>
  title.replace(/الموسم\s*(?=\d)/, 'Season ').replace(/\s+Season 1$/i, '');

/** "الموسم 2" -> "Season 2"; other Arabic is left out */
export const englishSeason = (season: string) => {
  const text = season.replace(/^الموسم\s*(?=\d)/, 'Season ');
  return /[\u0600-\u06ff]/.test(text) ? '' : text;
};

/** How far into a novel's chapter; 100% only once its end is in sight */
export const percent = (page: number, total: number) =>
  `${Math.floor((Math.min(page, total) / (total || 1)) * 100)}%`;

const count = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

export const countChapters = (n: number) => count(n, 'chapter', 'chapters');
export const countEpisodes = (n: number) => count(n, 'episode', 'episodes');
export const countSeries = (n: number) => count(n, 'title', 'titles');
export const countResults = (n: number) => count(n, 'result', 'results');

/** 2_400_000 -> "2.3 MB" */
export function sizeOf(bytes: number) {
  const kilobytes = bytes / 1024;
  if (kilobytes < 1000) return `${Math.ceil(kilobytes)} KB`;
  const megabytes = kilobytes / 1024;
  if (megabytes < 10) return `${megabytes.toFixed(1)} MB`;
  return megabytes < 1000
    ? `${Math.round(megabytes)} MB`
    : `${(megabytes / 1024).toFixed(1)} GB`;
}

const MINUTE = 60 * 1000;
const spans: [string, number][] = [
  ['y', 365 * 24 * 60 * MINUTE],
  ['mo', 30 * 24 * 60 * MINUTE],
  ['w', 7 * 24 * 60 * MINUTE],
  ['d', 24 * 60 * MINUTE],
  ['h', 60 * MINUTE],
  ['m', MINUTE],
];

/** A time in the past -> "3d ago" */
export function ago(time: number) {
  const passed = Date.now() - time;
  const span = spans.find(([, length]) => passed >= length);
  return span ? `${Math.floor(passed / span[1])}${span[0]} ago` : 'Just now';
}

/** When a chapter came out, as the sources' own dates are written */
export function dateOf(createdAt: string) {
  const minutes = Math.floor((Date.now() - Date.parse(createdAt)) / MINUTE);
  const before = (n: number, unit: string) =>
    `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  if (minutes < 60) return before(Math.max(1, minutes), 'minute');
  if (minutes < 24 * 60) return before(Math.floor(minutes / 60), 'hour');
  return new Date(createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** "16 hours ago" -> "16h ago", "Dec 18, 2026" -> "6d ago" */
export function shortDate(date: string) {
  const relative = date.match(
    /^(\d+) (?:(mo)nth|(s)econd|(m)inute|(h)our|(d)ay|(w)eek|(y)ear)s? ago$/,
  );
  if (relative) {
    return `${relative[1]}${relative.slice(2).find(Boolean)} ago`;
  }
  const day = Date.parse(date);
  if (Number.isNaN(day)) return date;
  // Only the day is known, so not how many hours.
  return Date.now() - day < 24 * 60 * MINUTE ? 'Today' : ago(day);
}
