import { AniListMedia, anilistPage } from './anilist';
import { ChapterLink, MangaDetails, MangaEntry, MangaInfo } from '../types';

/**
 * The sites are Arabic. Status, genres and dates are translated here; what
 * can't be translated comes from AniList where a source uses it. Titles and
 * chapter names are always shown as published.
 */

const months: Record<string, string> = {
  يناير: 'Jan',
  فبراير: 'Feb',
  مارس: 'Mar',
  أبريل: 'Apr',
  ابريل: 'Apr',
  إبريل: 'Apr',
  مايو: 'May',
  يونيو: 'Jun',
  يوليو: 'Jul',
  أغسطس: 'Aug',
  اغسطس: 'Aug',
  سبتمبر: 'Sep',
  أكتوبر: 'Oct',
  اكتوبر: 'Oct',
  نوفمبر: 'Nov',
  ديسمبر: 'Dec',
};

const units: [RegExp, string][] = [
  [/ثاني|ثوان/, 'second'],
  [/دقيق|دقائق/, 'minute'],
  [/ساع/, 'hour'],
  [/يوم|أيام|ايام/, 'day'],
  [/أسبوع|أسابيع|اسبوع|اسابيع/, 'week'],
  [/شهر|أشهر|شهور/, 'month'],
  [/سنة|سنوات|سنتين|عام|أعوام/, 'year'],
];

export function englishDate(date: string) {
  const absolute = date.match(/(\d{1,2})\s+(\S+?)[،,]?\s+(\d{4})/);
  if (absolute && months[absolute[2]]) {
    return `${months[absolute[2]]} ${absolute[1]}, ${absolute[3]}`;
  }
  const unit = units.find(([pattern]) => pattern.test(date))?.[1];
  if (!unit) return date;
  // Arabic has a dual form, so "two days" carries no digit.
  const n = Number(date.match(/\d+/)?.[0] ?? (/ين(\s|$)/.test(date) ? 2 : 1));
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
}

export function englishStatus(status: string) {
  if (/مستمر|يعرض/.test(status)) return 'Ongoing';
  if (/مكتمل|منته/.test(status)) return 'Completed';
  if (/متوقف|هدنة|استراحة/.test(status)) return 'Hiatus';
  if (/ملغ|ملغي/.test(status)) return 'Cancelled';
  return status;
}

const genres: Record<string, string> = {
  أكشن: 'Action',
  اكشن: 'Action',
  مغامرة: 'Adventure',
  مغامرات: 'Adventure',
  كوميديا: 'Comedy',
  كوميدي: 'Comedy',
  دراما: 'Drama',
  خيال: 'Fantasy',
  فانتازيا: 'Fantasy',
  فنتازيا: 'Fantasy',
  'خيال علمي': 'Sci-Fi',
  رومانسي: 'Romance',
  رومانسية: 'Romance',
  رومنسي: 'Romance',
  رعب: 'Horror',
  غموض: 'Mystery',
  نفسي: 'Psychological',
  إثارة: 'Thriller',
  اثارة: 'Thriller',
  تشويق: 'Suspense',
  مأساة: 'Tragedy',
  مأساوي: 'Tragedy',
  تراجيدي: 'Tragedy',
  تاريخي: 'Historical',
  رياضة: 'Sports',
  رياضي: 'Sports',
  مدرسي: 'School Life',
  'حياة مدرسية': 'School Life',
  'شريحة من الحياة': 'Slice of Life',
  'شرائح من الحياة': 'Slice of Life',
  'قوى خارقة': 'Superpowers',
  'خارق للطبيعة': 'Supernatural',
  'خارق للطبيعه': 'Supernatural',
  'ما وراء الطبيعة': 'Supernatural',
  'فنون قتالية': 'Martial Arts',
  'فنون قتال': 'Martial Arts',
  سحر: 'Magic',
  شياطين: 'Demons',
  'مصاصي دماء': 'Vampires',
  'مصاصي الدماء': 'Vampires',
  زومبي: 'Zombies',
  وحوش: 'Monsters',
  عسكري: 'Military',
  حربي: 'War',
  حرب: 'War',
  بوليسي: 'Police',
  جريمة: 'Crime',
  شرطة: 'Police',
  موسيقى: 'Music',
  طبخ: 'Cooking',
  طعام: 'Food',
  طبي: 'Medical',
  ألعاب: 'Games',
  العاب: 'Games',
  لعبة: 'Games',
  ميكا: 'Mecha',
  آليات: 'Mecha',
  فضاء: 'Space',
  حريم: 'Harem',
  إيسيكاي: 'Isekai',
  ايسيكاي: 'Isekai',
  'عالم آخر': 'Isekai',
  نينجا: 'Ninja',
  ساموراي: 'Samurai',
  شونين: 'Shounen',
  شوجو: 'Shoujo',
  سينين: 'Seinen',
  سينن: 'Seinen',
  جوسي: 'Josei',
  راشد: 'Adult',
  للكبار: 'Adult',
  'ون شوت': 'One-shot',
  ونشوت: 'One-shot',
  'ويب تون': 'Webtoon',
  ويبتون: 'Webtoon',
  ملون: 'Full Color',
  أطفال: 'Kids',
  حيوانات: 'Animals',
  'سفر عبر الزمن': 'Time Travel',
  'السفر عبر الزمن': 'Time Travel',
  تناسخ: 'Reincarnation',
  انتقام: 'Revenge',
  عنف: 'Violence',
  دموي: 'Gore',
  أساطير: 'Mythology',
  تاريخى: 'Historical',
  كوميدى: 'Comedy',
  إنتقام: 'Revenge',
  خارق: 'Supernatural',
  'فنون قتاليه': 'Martial Arts',
  'قوة خارقة': 'Superpowers',
  'شريحة حياة': 'Slice of Life',
  'حياة يومية': 'Slice of Life',
  'الحياة اليومية': 'Slice of Life',
  'الحياة المدرسيه': 'School Life',
  'علم نفسي': 'Psychological',
  'رعب نفسي': 'Psychological Horror',
  'العاب الكترونية': 'Video Games',
  'العاب تقليدية': 'Traditional Games',
  'الواقع الافتراضي': 'Virtual Reality',
  زمكانى: 'Time Travel',
  نظام: 'System',
  صقل: 'Cultivation',
  'تصعيد قوى': 'Power Progression',
  'بطل غير اعتيادي': 'Unusual Hero',
  'عنف دموي': 'Gore',
  بقاء: 'Survival',
  'مصاصو دماء': 'Vampires',
  'نهاية العالم': 'Post-Apocalyptic',
  'رجوع بالزمن': 'Time Travel',
  أسرار: 'Mystery',
  عموض: 'Mystery',
  ألغاز: 'Mystery',
  'حل الألغاز': 'Mystery',
  'غموض تدريجي': 'Mystery',
  'غموض نفسي': 'Psychological',
  تحقيقات: 'Detective',
  أشباح: 'Ghosts',
  'أكشن مغامرة': 'Action',
  'اكشن مغامرات': 'Action',
  'إثارة وتشويق': 'Thriller',
  إسلامي: 'Islamic',
  'إنتقال الى عالم أخر': 'Isekai',
  'انتقال إلى عالم آخر': 'Isekai',
  استراتيجي: 'Strategy',
  'العصر الحديث': 'Modern',
  'بطل ذكي': 'Smart Hero',
  'بطل رمادي': 'Antihero',
  'بطل شرير': 'Villain Hero',
  'بطل مضاد': 'Antihero',
  'مضاد البطل': 'Antihero',
  'بطل ناضج': 'Mature Hero',
  'بطل وقح': 'Shameless Hero',
  'بقاء على قيد الحياة': 'Survival',
  نجاة: 'Survival',
  'بناء إمبراطورية': 'Kingdom Building',
  'بناء ممالك': 'Kingdom Building',
  'بناء مملكة': 'Kingdom Building',
  تاريخ: 'Historical',
  تدريب: 'Training',
  'تطور شخصيات': 'Character Growth',
  'تقمص شخصيات': 'Transmigration',
  'حرب بين النجوم': 'Space War',
  حروب: 'War',
  خوارق: 'Supernatural',
  'ظواهر خارقة للطبيعة': 'Supernatural',
  'خيال علمي مظلم': 'Sci-Fi',
  'خيال مظلم': 'Dark Fantasy',
  'داخل لعبة': 'Games',
  دهاليز: 'Dungeons',
  زنزانات: 'Dungeons',
  'رعب كوني': 'Cosmic Horror',
  زراعة: 'Cultivation',
  'سفر بالزمن': 'Time Travel',
  'سلالة نادرة': 'Bloodline',
  سنين: 'Seinen',
  سوداوي: 'Dark',
  مظلمة: 'Dark',
  سياسة: 'Politics',
  سياسية: 'Politics',
  'صراعات سياسية': 'Politics',
  شوانهوان: 'Xuanhuan',
  شيانشيا: 'Xianxia',
  ووشيا: 'Wuxia',
  عائلي: 'Family',
  عسكرية: 'Military',
  عشائر: 'Clans',
  'غير بشري': 'Nonhuman',
  'فان فيكشن': 'Fan Fiction',
  فانفيك: 'Fan Fiction',
  فلسفي: 'Philosophical',
  'فنون القتال': 'Martial Arts',
  'قصة قصيرة': 'Short Story',
  قصيرة: 'Short Story',
  كوميدية: 'Comedy',
  مأسأة: 'Tragedy',
  ماساة: 'Tragedy',
  مؤامرة: 'Conspiracy',
  'مكر و خداع': 'Conspiracy',
  'ما بعد الكارثة': 'Post-Apocalyptic',
  'ما بعد نهاية العالم': 'Post-Apocalyptic',
  مدرسية: 'School Life',
  ميثولوجيا: 'Mythology',
  ناضج: 'Mature',
  'هوية مخفية': 'Hidden Identity',
  أعراق: 'Races',
  'عالم واسع': 'Vast World',
  مانجا: 'Manga',
  مانهوا: 'Manhwa',
  مانها: 'Manhua',
};

/** Some write "the science fiction" */
export const englishGenre = (genre: string) =>
  genres[genre.trim()] ??
  genres[genre.trim().replace(/(^|\s)ال/g, '$1')] ??
  genre;

/** Several Arabic ones can mean the same */
const englishGenres = (list: string[]) => [...new Set(list.map(englishGenre))];

const englishDates = (chapters: ChapterLink[]) =>
  chapters.map((chapter) => ({
    ...chapter,
    date: chapter.date && englishDate(chapter.date),
  }));

export const englishEntry = (entry: MangaEntry): MangaEntry => ({
  ...entry,
  status: entry.status && englishStatus(entry.status),
  genres: entry.genres && englishGenres(entry.genres),
  chapters: entry.chapters && englishDates(entry.chapters),
});

export const englishInfo = (info: MangaInfo): MangaInfo => ({
  ...info,
  status: info.status && englishStatus(info.status),
  genres: englishGenres(info.genres),
});

export const englishDetails = (details: MangaDetails): MangaDetails => ({
  ...englishInfo(details),
  chapters: englishDates(details.chapters),
});

/** Empty for Arabic text, so it is left out instead of shown */
export const latin = (text?: string) =>
  /[\u0600-\u06ff]/.test(text ?? '') ? '' : text;

export const withAniListEntry = (
  entry: MangaEntry,
  media: AniListMedia | null,
): MangaEntry => ({
  ...entry,
  author: media?.author || latin(entry.author),
  status: media?.status || latin(entry.status),
  description: media?.description || latin(entry.description),
  type: media?.type || entry.type,
  bannerURL: media?.banner || entry.bannerURL,
  genres: media?.genres ?? entry.genres?.filter((genre) => latin(genre)),
  score: media?.score,
  pubYear: media?.year || entry.pubYear,
  animeId: media?.animeId || undefined,
});

export const withAniListDetails = (
  details: MangaDetails,
  media: AniListMedia | null,
): MangaDetails => {
  const sameAsTitle = (name?: string) =>
    name?.toLowerCase() === details.title.toLowerCase();
  const otherName = [media?.english, media?.romaji, latin(details.altTitle)]
    .filter(Boolean)
    .find((name) => !sameAsTitle(name));
  return {
    ...details,
    bannerURL: media?.banner || details.bannerURL,
    altTitle: otherName,
    description: media?.description || latin(details.description) || '',
    genres: media?.genres.length
      ? media.genres
      : details.genres.filter((genre) => latin(genre)),
    author: media?.author || latin(details.author),
    artist: media?.artist || latin(details.artist),
    status: media?.status || latin(details.status),
    pubYear: media?.year || details.pubYear,
    type: media?.type || details.type,
    score: media?.score,
    totalChapters: media?.totalChapters,
    anilistId: media?.id ?? details.anilistId,
    anilistURL: anilistPage('manga', media?.id ?? details.anilistId),
    animeId: media?.animeId || undefined,
  };
};

/**
 * For novels, which keep their own status and chapters. Often only the manga or
 * the anime is on AniList, whose score, year and author are not the novel's.
 */
export function withNovelInfo<T extends MangaEntry | MangaDetails>(
  novel: T,
  media: AniListMedia | null,
): T {
  const same = media?.type === 'Novel' ? media : null;
  return {
    ...novel,
    // Nothing of a novel goes to AniList, so nothing else has to know it.
    anilistId: undefined,
    animeId: novel.animeId ?? (media?.animeId || undefined),
    bannerURL: media?.banner,
    description: media?.description || novel.description,
    genres: media?.genres.length ? media.genres : novel.genres,
    author: same?.author || novel.author,
    score: same?.score,
    pubYear: same?.year || novel.pubYear,
  };
}
