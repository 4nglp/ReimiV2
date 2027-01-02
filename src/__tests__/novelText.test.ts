import {
  PAUSE,
  directionIn,
  directionOf,
  directionOfAll,
  isScrambled,
  readable,
} from '../renderer/lib/novelText';

const chapter = (...lines: string[]) => lines.join('\n\n');
const story = Array.from({ length: 12 }, (_, i) => `كان هذا السطر رقم ${i}.`);

describe('the text of a novel', () => {
  test('is split into paragraphs, without empty ones', () => {
    expect(readable('أ\n\n\u200f\n\n  ب  \nج')).toEqual({
      name: undefined,
      text: ['أ', 'ب', 'ج'],
    });
  });

  test.each([
    ['الفصل 97: القلعة', 'القلعة'],
    ['1724 – عويل المنطقة', 'عويل المنطقة'],
    ['الفصل 41 · الملاك', 'الملاك'],
    ['الفصل 255: · الجولة', 'الجولة'],
    ['Chapter 429: 429 : العديد', 'العديد'],
    ['535:ساحات التدريب', 'ساحات التدريب'],
    ['Chapter 11', undefined],
    ['001', undefined],
  ])('takes the heading "%s" off', (heading, name) => {
    expect(readable(chapter(heading, ...story))).toEqual({ name, text: story });
  });

  test('takes headings and ornaments off together', () => {
    const lines = ['الفصل 1415', '1414 – الرسالة', '▬▬▬ ❃ ◈ ❃ ▬▬▬', ...story];
    expect(readable(chapter(...lines))).toEqual({
      name: 'الرسالة',
      text: story,
    });
    expect(readable(chapter('محتوى الفصل محمي', ...story)).text).toEqual(story);
  });

  test('a sentence that begins with a number stays', () => {
    const lines = ['30 جنديا وقفوا هناك.', ...story];
    expect(readable(chapter(...lines)).text).toEqual(lines);
  });

  test('ornaments are pauses, silence is not', () => {
    const lines = ['أ', '****', '= = =', '“…”', '“-”', '…', 'ب', '———'];
    expect(readable(chapter(...lines)).text).toEqual([
      'أ',
      PAUSE,
      '“…”',
      '“-”',
      '…',
      'ب',
    ]);
  });

  test('a chapter that is there many times is shown once', () => {
    const again = Array.from({ length: 40 }, () => story).flat();
    expect(readable(chapter(...again)).text).toEqual(story);
    // With a title that isn't repeated, and something new in between
    const lines = ['مقدمة', ...story, 'شيء جديد', ...story, ...story];
    expect(readable(chapter(...lines)).text).toEqual([
      'مقدمة',
      ...story,
      'شيء جديد',
    ]);
  });

  test('refrains stay', () => {
    const refrain = ['لا.', 'لا.', 'لا.', 'لا.'];
    const lines = [...story, ...refrain, 'نعم.', ...refrain];
    expect(readable(chapter(...lines)).text).toEqual(lines);
  });

  test('a chapter without a single break gets some', () => {
    const { text } = readable('كان الطريق طويلا جدا. '.repeat(400));
    expect(text.length).toBeGreaterThan(5);
    expect(text.every((piece) => /\.$/.test(piece))).toBe(true);
  });

  test('is read from the right, unless it is all in Latin letters', () => {
    expect(directionOf('قال John')).toBe('rtl');
    expect(directionOf('“…”')).toBe('rtl');
    expect(directionOf('Level up!')).toBe('ltr');
    expect(directionOfAll([...story, 'Level up!', '…'])).toBe('rtl');
    expect(directionOfAll(['Level up!', '…', '* * *', '“?”'])).toBe('ltr');
    expect(directionIn('ltr', '“…”')).toBe('ltr');
    expect(directionIn('rtl', 'Level up!')).toBe('ltr');
  });
});

test('text with its words turned around is told apart', () => {
  const turned = [
    'تحت سوداء وهاالت شاحبة بشرة ذو المظهر ضعيف شاب جلس',
    'الرخيص االصطناعي النوع ليس',
    'الفقيرة األحياء ذوي للمواطنين فقط متاحًا',
    'االنتهاء وشك على حياته كانت شيء، كل فبعد .',
    'واألمر اإلنسان االسم',
  ];
  expect(isScrambled(turned)).toBe(true);
  expect(
    isScrambled([
      'كانت حياته على وشك الانتهاء، والأمر الآن للإنسان والأحياء الفقيرة.',
      'الألم أإلى هنا؟ أأل ذلك؟',
    ]),
  ).toBe(false);
  // A single slip in a chapter that is fine
  expect(isScrambled([...Array(50).fill('جلس شاب ضعيف'), 'األمر'])).toBe(false);
  expect(isScrambled(['Only English'])).toBe(false);
});
