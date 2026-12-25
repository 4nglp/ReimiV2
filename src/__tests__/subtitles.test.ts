import {
  languageOf,
  parseAss,
  parseSrt,
  pickTrack,
} from '../renderer/lib/subtitles';

const script = (...lines: string[]) =>
  parseAss(
    [
      '[Script Info]',
      'PlayResX: 640',
      'PlayResY: 360',
      '[V4+ Styles]',
      'Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,Strikeout,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding',
      'Style: Default,Trebuchet MS,24,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,0010,0010,0018,0',
      'Style: Top,Arial,20,&H000000FF,&H000000FF,&H00000000,&H00000000,-1,-1,0,0,100,100,0,0,1,2,1,8,10,10,18,0',
      '[Events]',
      'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      ...lines.map((line) => `Dialogue: 0,0:00:01.50,0:01:03.02,${line}`),
    ].join('\r\n'),
  ).cues;
const textOf = (cue: ReturnType<typeof script>[number]) =>
  cue.parts.map(({ text }) => text).join('');

describe('SubStation Alpha', () => {
  test('a line has its time, style and commas', () => {
    const [cue] = script(
      'Default,Frieren,0000,0000,0000,,Well, yes.\\NOf course',
    );
    expect(cue).toMatchObject({
      start: 1.5,
      end: 63.02,
      align: 2,
      margins: [10, 10, 18],
    });
    expect(textOf(cue)).toBe('Well, yes.\nOf course');
    expect(cue.parts[0].look).toMatchObject({
      font: 'Trebuchet MS',
      size: 24,
      bold: false,
    });
  });

  test('its own margins come before those of the style', () => {
    expect(script('Top,,0,0,40,,Up here')[0]).toMatchObject({
      align: 8,
      margins: [10, 10, 40],
    });
  });

  test('its lines go from left to right, those of SRT as their words do', () => {
    expect(script('Default,,0,0,0,,.نعم')[0].dir).toBe('ltr');
    expect(parseSrt('00:00:01,000 --> 00:00:02,000\nنعم.').cues[0].dir).toBe(
      'auto',
    );
  });

  test('colors are written backwards', () => {
    expect(script('Top,,0,0,0,,Red')[0].parts[0].look.color).toBe(
      'rgb(255 0 0 / 1)',
    );
  });

  test('tags change the words after them', () => {
    const [cue] = script('Default,,0,0,0,,He {\\i1}did{\\i0} it');
    expect(cue.parts.map(({ text, look }) => [text, look.italic])).toEqual([
      ['He ', false],
      ['did', true],
      [' it', false],
    ]);
    const [reset] = script('Default,,0,0,0,,{\\i1\\fs40}Big{\\r} small');
    expect(reset.parts[1].look).toMatchObject({ italic: false, size: 24 });
  });

  test('a sign keeps its place, and what it begins as', () => {
    const [cue] = script(
      "Default,,0,0,0,,{\\an5\\fad(1,473)\\fs25\\fnGeorgia\\fsp3.9\\pos(322,230.5)\\c&HFFFCFE&\\t(989,4326,\\c&HEFC777&)}Beyond Journey's End",
    );
    expect(cue).toMatchObject({ align: 5, at: { x: 322, y: 230.5 } });
    expect(cue.parts[0].look).toMatchObject({
      font: 'Georgia',
      size: 25,
      spacing: 3.9,
      color: 'rgb(254 252 255 / 1)',
    });
  });

  test('drawings and empty lines are left out', () => {
    expect(
      script(
        'Default,,0,0,0,,{\\p1}m 0 0 l 100 0{\\p0}',
        'Default,,0,0,0,,{\\an8} ',
      ),
    ).toEqual([]);
  });
});

test('SRT, with the little it can say', () => {
  const { cues } = parseSrt(
    '1\r\n00:01:02,500 --> 00:01:04,000\r\n<i>Who</i> is <font color="red">it</font>?\r\nMe\r\n\r\n2\r\n00:02:00,000 --> 00:02:01,000\r\n{\\an8}Up &amp; away\r\n',
  );
  expect(cues).toHaveLength(2);
  expect(cues[0]).toMatchObject({ start: 62.5, end: 64, align: 2 });
  expect(textOf(cues[0])).toBe('Who is it?\nMe');
  expect(cues[0].parts[0].look.italic).toBe(true);
  expect(cues[1].align).toBe(8);
  expect(textOf(cues[1])).toBe('Up & away');
});

describe('choosing a track', () => {
  const track = (name: string, language: string, signs = false) => ({
    name,
    language,
    signs,
  });
  const tracks = [
    track('English - Forced', 'en', true),
    track('English - CC', 'en'),
    track('English', 'en'),
    track('Spanish (Latin America)', 'es-419'),
    track('Arabic', 'ar'),
  ];
  const pick = (language: string, name = '', list = tracks) =>
    pickTrack(list, { language, name }, 'en')?.name;

  test('the plainest in the language', () => {
    expect(pick('en')).toBe('English');
    expect(pick('ar')).toBe('Arabic');
  });

  test('the very one, if it is there again', () => {
    expect(pick('en', 'English - Forced')).toBe('English - Forced');
    expect(pick('en', 'English [MTBB]')).toBe('English');
  });

  test('a language nearby, or else English', () => {
    expect(pick('es')).toBe('Spanish (Latin America)');
    expect(pick('de')).toBe('English');
    expect(pick('de', '', [track('French', 'fr')])).toBeUndefined();
  });
});

test('languages have their names', () => {
  expect(languageOf('ja')).toBe('Japanese');
  expect(languageOf('not a code')).toBe('not a code');
});
