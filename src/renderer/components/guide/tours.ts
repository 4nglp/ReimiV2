import { hasCloud } from '../../lib/cloud';
import type { HowTo, PageKind, Step } from '../../lib/guide';
import { circle, isFriend } from '../../lib/circle';
import { canName } from '../../lib/ownTitle';
import { account, cloudUser, library, prefs } from '../../lib/store';
import { isAnimeSource } from '../../sources/anime';
import { sourceGroups, SourceKind } from '../../sources/shown';

/*
 * Everything the guide says. A step is a few lines: where it is, what it points
 * at (`data-tour` there), and one or two sentences. It may open a form, but
 * nothing here ever presses what saves, sends or removes something.
 */

const firstOf = (kind: SourceKind) =>
  sourceGroups
    .find((group) => group.kind === kind)!
    .sources.find(({ id }) => !prefs.get().sourcesOff.includes(id))?.id;
export const firstSource = () =>
  firstOf('Anime') ?? firstOf('Manga') ?? firstOf('Novels') ?? '';
/** Novels are read like manga. */
export const sourceToRead = () => firstOf('Manga') ?? firstOf('Novels') ?? '';
export const sourceToWatch = () => firstOf('Anime') ?? '';

const toSource = () => `/${firstSource()}`;
const canWatch = () => !!sourceToWatch();
const canRead = () => !!sourceToRead();
const canBrowse = () => !!firstSource();
const isLoggedIn = () => {
  const user = cloudUser.get();
  return !!user && !user.expired;
};
const hasFriends = () => isLoggedIn() && !!circle.get()?.people.some(isFriend);

export const GROUPS = [
  'Find',
  'Keep',
  'Watch',
  'Read',
  'Stay up to date',
  'Friends and accounts',
];

const search: Step = {
  at: 'search',
  title: 'Search from any page',
  text: 'Press / and type a name. It looks where you are: in your library, or on the source that is open.',
};
const scope: Step = {
  at: 'scope',
  title: 'Look somewhere else',
  text: 'This says where it looks. Press it, or type / once more, to choose a source, a category or everywhere at once.',
};
const genres: Step = {
  at: 'genres',
  title: 'Choose a genre',
  text: 'Its titles take the place of the newest ones below. All brings those back.',
};
const card: Step = {
  menu: 'card',
  at: 'dialog.sheet[open]',
  title: 'Right click a cover',
  text: 'You see what it is about and where to go on, without leaving the page. This works on covers everywhere.',
};
const keepIt: Step = {
  at: 'library-buttons',
  title: 'Keep it in your library',
  text: 'Add to library keeps the title with your place in it. Once it is there, you can add it to a category as well.',
};
const heart: Step = {
  at: 'heart',
  title: 'Give it a heart',
  text: 'It then shows under Favorites, also when it isn’t in your library.',
};
const answer: Step = {
  at: 'message',
  title: 'Answer a message',
  text: 'Point at it and press the arrow. They get a notification. The dots beside it have the rest, like copying or reporting.',
};
const poster: Step = {
  press: 'change-poster',
  at: 'dialog.sheet[open]',
  title: 'Choose another poster',
  text: 'Pick one of these, or use a link or a picture from your computer. It only changes what you see.',
};
const watch: Step = {
  at: 'start',
  title: 'Start here',
  text: 'It opens the first episode, and later the one where you stopped. Reimi remembers your place by itself.',
};
const episodes: Step = {
  at: 'episode',
  title: 'Or pick an episode',
  text: 'Right click one to mark it as watched, with all those before it if you like.',
};
const markEpisodes: Step = {
  at: 'mark',
  title: 'Mark many at once',
  text: 'For what you have seen somewhere else: all of them, or a range from one to another.',
};
const read: Step = {
  at: 'start',
  title: 'Start here',
  text: 'It opens the first chapter, and later the page where you stopped.',
};
const chapters: Step = {
  at: 'chapter',
  title: 'Or pick a chapter',
  text: 'Right click one to mark it as read, or to download it.',
};
const downloadMenu: Step = {
  press: 'download',
  at: '[role="menu"]:not([data-closing])',
  title: 'Choose how many',
  text: 'They are saved one after another while you do something else. Nothing is saved until you choose.',
};
const markChapters: Step = {
  at: 'mark',
  title: 'Mark many at once',
  text: 'For what you have read somewhere else: all of them, or a range from one to another.',
};
const related: Step = {
  at: 'related',
  title: 'What belongs with it',
  text: 'The seasons before and after it, and the manga it comes from. A click looks for it on your sources.',
};
const newCategory: Step = {
  press: 'new-category',
  at: 'category-name',
  title: 'Give it a name',
  text: 'Anything you like, such as Weekend or With friends.',
};
const categoryTitles: Step = {
  press: 'new-category',
  at: 'save-category',
  title: 'Create it when you are ready',
  text: 'It then has a place in the sidebar. Drag covers from your library onto it to fill it.',
};
const bell: Step = {
  at: 'bell',
  title: 'What is new',
  text: 'New chapters and episodes of your library, messages and friends who come online are all in here.',
};
const logIn: Step = {
  to: '/settings?to=account',
  at: 'account',
  title: 'Your Reimi account',
  text: 'With one, your library, progress and settings are the same on every computer. You log in with Google, in your browser.',
};
const makePublic: Step = {
  to: '/profile',
  press: 'make-public',
  at: 'dialog.sheet[open]',
  title: 'Choose what others see',
  text: 'Pick a username and what is on your profile. It stays private until you save this.',
};

/** The first look around, about a minute */
export const welcomeTour: Step[] = [
  {
    to: '/',
    at: 'aside a[href="/"]',
    title: 'Your library',
    text: 'What you keep is here, and Reimi opens with it. It starts with what you stopped in the middle of.',
  },
  {
    at: 'sources',
    title: 'Where titles come from',
    text: 'Each of these is a site. Open one to see what is new and popular there. Top pick is a good one to begin with.',
  },
  { ...search, title: 'Know what you want?' },
  {
    at: 'new-category',
    title: 'Sort them your way',
    text: 'Make categories, then drag covers from your library onto them.',
  },
  bell,
  {
    at: 'aside a[href="/settings"]',
    title: 'Make it yours',
    text: 'The player, the reader, the sources and all shortcuts can be changed here. The guide is here too.',
  },
  {
    at: 'help',
    title: 'Stuck somewhere?',
    text: 'Press ? on any page and Reimi shows you what is on it.',
  },
];

export const howTos: HowTo[] = [
  {
    id: 'search',
    title: 'Search for a title',
    group: 'Find',
    words: 'find look name everywhere command slash',
    pages: ['library', 'category', 'source', 'search'],
    steps: [search, scope],
  },
  {
    id: 'browse',
    title: 'Browse by genre',
    group: 'Find',
    words: 'action romance filter tags discover explore popular trending new',
    pages: ['source'],
    when: canBrowse,
    steps: [
      {
        to: toSource,
        at: 'aside a[aria-current="page"]',
        title: 'Open a source',
        text: 'Each one has its own titles. If one doesn’t have what you want, another may.',
      },
      genres,
    ],
  },
  {
    id: 'about',
    title: 'See what a title is about',
    group: 'Find',
    words: 'details description right click info synopsis summary',
    pages: ['source', 'search', 'library'],
    when: canBrowse,
    steps: [
      {
        to: toSource,
        at: 'card',
        title: 'Any cover',
        text: 'A click opens it.',
      },
      card,
    ],
  },
  {
    id: 'states',
    title: 'See only what you haven’t started',
    group: 'Find',
    words: 'filter library in progress new caught up unfinished sort',
    pages: ['library'],
    when: () => library.get().length > 1,
    steps: [
      {
        to: '/',
        at: 'states',
        title: 'How far you are',
        text: 'In progress, new, not started or caught up: pick one to see only those titles.',
      },
    ],
  },
  {
    id: 'tonight',
    title: 'Find something for tonight',
    group: 'Find',
    words: 'time how long short evening what to watch read suggest fits',
    pages: ['library'],
    when: () => library.get().length > 0,
    steps: [
      {
        to: '/',
        at: 'tonight',
        title: 'What fits tonight?',
        text: 'Say how long you have, and it picks from your library: two episodes of this, or six chapters of that.',
      },
    ],
  },
  {
    id: 'sources',
    title: 'Hide sources you don’t use',
    group: 'Find',
    words: 'sites turn off language arabic english sidebar adult 18 sections',
    pages: ['source', 'settings'],
    steps: [
      {
        to: '/settings?to=sources',
        at: 'sources-shown',
        title: 'Turn a source off',
        text: 'It leaves the sidebar and the search. What your library has from it still opens.',
      },
      {
        at: 'sections-shown',
        title: 'And what is on their pages',
        text: 'Leave out the rows you never look at.',
      },
    ],
  },
  {
    id: 'keep',
    title: 'Add a title to your library',
    group: 'Keep',
    words: 'save favorite heart bookmark list follow',
    pages: ['source', 'library', 'anime', 'manga'],
    when: canBrowse,
    steps: [
      { ...keepIt, open: 'new' },
      heart,
      {
        at: 'aside a[href="/"]',
        title: 'Find it again',
        text: 'Everything you added is in here, the last one you opened first.',
      },
    ],
  },
  {
    id: 'category',
    title: 'Make a category',
    group: 'Keep',
    words: 'group folder shelf list sort organize order drag',
    pages: ['library', 'category'],
    steps: [
      {
        to: '/',
        at: 'new-category',
        title: 'Start one here',
        text: 'A title can be in several categories.',
      },
      newCategory,
      categoryTitles,
    ],
  },
  {
    id: 'poster',
    title: 'Change a poster',
    group: 'Keep',
    words: 'cover picture image artwork',
    pages: ['anime', 'manga'],
    when: canBrowse,
    steps: [
      {
        open: 'new',
        at: 'poster',
        title: 'Point at the poster',
        text: 'Change poster shows up on it.',
      },
      poster,
    ],
  },
  {
    id: 'move',
    title: 'Move a title to another source',
    group: 'Keep',
    words: 'switch change site english arabic broken down transfer migrate',
    pages: ['library', 'category'],
    when: () => library.get().length > 0,
    steps: [
      {
        to: '/',
        menu: 'li[data-tour="title"] article',
        at: '[role="menu"]:not([data-closing])',
        title: 'Right click a cover',
        text: 'Move to another source looks for it on the others. You see what comes along, like your place and categories, before anything is changed.',
      },
    ],
  },
  {
    id: 'watch',
    title: 'Watch an anime',
    group: 'Watch',
    words: 'episode play stream movie season continue resume',
    pages: ['anime', 'source'],
    when: canWatch,
    steps: [{ ...watch, open: 'anime' }, episodes, markEpisodes],
  },
  {
    id: 'subtitles',
    title: 'Choose audio and subtitles',
    group: 'Watch',
    words: 'language dub sub voice captions japanese english arabic',
    pages: ['player', 'anime', 'settings'],
    when: canWatch,
    steps: [
      {
        to: '/settings?to=player',
        at: 'audio',
        title: 'What you hear',
        text: 'Reimi picks this language in every episode that has it.',
      },
      {
        at: 'subtitles',
        title: 'What you read',
        text: 'You can change both while watching too, under Settings in the player.',
      },
    ],
  },
  {
    id: 'skip',
    title: 'Skip intros and credits',
    group: 'Watch',
    words: 'opening ending automatic next episode',
    pages: ['player', 'settings'],
    when: canWatch,
    steps: [
      {
        to: '/settings?to=player',
        at: 'skip-intros',
        title: 'Skip intros',
        text: 'Turned on, you don’t have to press anything. New anime may not have the times for it yet.',
      },
      {
        at: 'skip-credits',
        title: 'Skip credits',
        text: 'It then goes to the end, where the next episode is offered.',
      },
    ],
  },
  {
    id: 'player-keys',
    title: 'Change the player’s shortcuts',
    group: 'Watch',
    words: 'keyboard keys buttons hotkeys controls volume pause',
    pages: ['player', 'settings'],
    when: canWatch,
    steps: [
      {
        to: '/settings?to=player',
        press: 'player-keys',
        at: 'dialog.sheet[open]',
        title: 'Every key of the player',
        text: 'Click one and press the key you want instead.',
      },
    ],
  },
  {
    id: 'read',
    title: 'Read a manga or novel',
    group: 'Read',
    words: 'chapter page book continue resume start',
    pages: ['manga', 'source'],
    when: canRead,
    steps: [{ ...read, open: 'manga' }, chapters, markChapters],
  },
  {
    id: 'download',
    title: 'Read without a connection',
    group: 'Read',
    words: 'offline download save plane internet chapters',
    pages: ['manga', 'downloads'],
    when: canRead,
    steps: [
      {
        open: 'manga',
        at: 'download',
        title: 'Download chapters',
        text: 'Those you download open without the internet.',
      },
      downloadMenu,
      {
        at: 'aside a[href="/downloads"]',
        title: 'They are kept here',
        text: 'You see what is being saved, and can remove what you have read.',
      },
    ],
  },
  {
    id: 'reader',
    title: 'Change how pages look',
    group: 'Read',
    words: 'strip scroll zoom view right left fit webtoon speed',
    pages: ['reader', 'settings'],
    when: canRead,
    steps: [
      {
        to: '/settings?to=reader',
        at: 'reader-fit',
        title: 'Each title its own way',
        text: 'Manhwa open as a strip and manga from right to left. Change it while reading, and it stays so for that title.',
      },
      {
        at: 'reader-view',
        title: 'One page, or all in a strip',
        text: 'A strip is best for webtoons.',
      },
      {
        at: 'reader-next',
        title: 'Which way it goes',
        text: 'Manga is read from right to left. Choose the side the next page is on.',
      },
      {
        at: 'reader-speed',
        title: 'How far it scrolls',
        text: 'If the wheel feels too slow or too fast, change it here.',
      },
    ],
  },
  {
    id: 'reader-bar',
    title: 'Move or hide the progress bar',
    group: 'Read',
    words: 'progress line top bottom left right side direction hidden place',
    pages: ['reader', 'settings'],
    when: canRead,
    steps: [
      {
        to: '/settings?to=reader',
        at: 'reader-bar',
        title: 'Any edge, or none',
        text: 'Choose where it is while you read. Below that is which way it fills. A right click in the reader has both too.',
      },
    ],
  },
  {
    id: 'spoilers',
    title: 'Hide spoilers',
    group: 'Watch',
    words: 'spoiler blur names titles pictures thumbnails episodes chapters',
    pages: ['anime', 'manga', 'settings'],
    steps: [
      {
        to: '/settings?to=sources',
        at: 'spoilers',
        title: 'Nothing given away',
        text: 'Names and pictures of what you haven’t come to yet are blurred. Click one to see it anyway.',
      },
    ],
  },
  {
    id: 'recap',
    title: 'Remember where you were',
    group: 'Read',
    words: 'recap last pages away forgot remind long time where was i',
    pages: ['reader', 'settings'],
    when: canRead,
    steps: [
      {
        to: '/settings?to=reader',
        at: 'recap',
        title: 'After a long time away',
        text: 'Two weeks after you last opened a title, you see its last pages again before you go on.',
      },
    ],
  },
  {
    id: 'novel-text',
    title: 'Make a novel’s text larger',
    group: 'Read',
    words: 'font size letters spacing width small big',
    pages: ['reader', 'settings'],
    when: () => !!firstOf('Novels'),
    steps: [
      {
        to: '/settings?to=novels',
        at: 'novel-size',
        title: 'Text size',
        text: 'You see the difference right here.',
      },
      {
        at: 'novel-width',
        title: 'Width',
        text: 'Shorter lines are easier to follow in a large window.',
      },
    ],
  },
  {
    id: 'reader-keys',
    title: 'Change the reader’s shortcuts',
    group: 'Read',
    words: 'keyboard keys buttons hotkeys controls page',
    pages: ['reader', 'settings'],
    when: canRead,
    steps: [
      {
        to: '/settings?to=reader',
        press: 'reader-keys',
        at: 'dialog.sheet[open]',
        title: 'Every key of the reader',
        text: 'Click one and press the key you want instead.',
      },
    ],
  },
  {
    id: 'backup',
    title: 'Keep a backup of everything',
    group: 'Keep',
    words: 'backup export import restore file save move computer transfer',
    pages: ['settings', 'library'],
    steps: [
      {
        to: '/settings?to=backup',
        at: 'backup-save',
        title: 'One file with everything',
        text: 'Your library, progress, categories, favorites and settings. Keep it wherever you like. Logins and downloads aren’t in it.',
      },
      {
        at: 'backup-open',
        title: 'And back again',
        text: 'Choose the file here, on this computer or another. It only adds what is missing, so nothing newer is lost.',
      },
    ],
  },
  {
    id: 'notifications',
    title: 'Hear of new chapters and episodes',
    group: 'Stay up to date',
    words:
      'notification bell alert release update messages windows desktop toast sound',
    pages: ['library', 'settings'],
    steps: [
      bell,
      {
        to: '/settings?to=notifications',
        at: 'notify-new',
        title: 'New chapters and episodes',
        text: 'Reimi looks for those of your library while it is open. Turn off what you don’t want to hear about.',
      },
      {
        at: 'notify-windows',
        title: 'Also while you do something else',
        text: 'Windows shows them when another app is in front. A click takes you to what it is about.',
      },
    ],
  },
  {
    id: 'calendar',
    title: 'See when an episode airs',
    group: 'Stay up to date',
    words: 'schedule week date time today airing calendar',
    pages: ['calendar', 'library'],
    // Without any it is empty.
    when: () =>
      canWatch() &&
      library.get().some(({ path }) => isAnimeSource(path.split('/')[1])),
    steps: [
      {
        to: '/calendar',
        at: 'calendar',
        title: 'Your week',
        text: 'It lists the anime in your library that still get episodes, in your own time.',
      },
      {
        at: 'week',
        title: 'Look further ahead',
        text: 'The arrows go up to three weeks on.',
      },
    ],
  },
  {
    id: 'account',
    title: 'Keep it all on every computer',
    group: 'Friends and accounts',
    words: 'login google sync save backup cloud reimi',
    pages: ['profile', 'settings'],
    when: () => hasCloud,
    steps: [logIn],
  },
  {
    id: 'anilist',
    title: 'Link your AniList',
    group: 'Friends and accounts',
    words: 'track tracking login list myanimelist',
    pages: ['profile', 'settings'],
    steps: [
      {
        to: '/settings?to=anilist',
        at: 'anilist',
        title: 'Your AniList account',
        text: 'Once you are logged in, what you finish here is marked there, and the other way around.',
      },
    ],
  },
  {
    id: 'bring-in',
    title: 'Bring in your AniList',
    group: 'Keep',
    words: 'import list anilist library watching planning completed',
    pages: ['library', 'settings'],
    when: () => !!account.get() && !account.get()?.expired,
    steps: [
      {
        to: '/settings?to=anilist',
        at: 'bring-in',
        title: 'Your lists, in your library',
        text: 'Reimi looks for each title on your sources and shows what it found. Your place comes along, as AniList has it.',
      },
    ],
  },
  {
    id: 'discord',
    title: 'Show it on Discord, or not',
    group: 'Friends and accounts',
    words: 'status presence activity privacy hide',
    pages: ['settings'],
    steps: [
      {
        to: '/settings?to=discord',
        at: 'discord',
        title: 'Show on your profile',
        text: 'Turned on, your friends on Discord see what you watch and read.',
      },
    ],
  },
  {
    id: 'public',
    title: 'Let friends find you',
    group: 'Friends and accounts',
    words: 'public profile username share private',
    pages: ['profile', 'people'],
    when: () => hasCloud && isLoggedIn(),
    steps: [
      {
        to: '/profile',
        at: 'make-public',
        title: 'Your profile is yours',
        text: 'Nobody else sees it unless you make it public here.',
      },
      makePublic,
    ],
  },
  {
    id: 'own-title',
    title: 'Create your own title',
    group: 'Friends and accounts',
    words: 'role badge day one member name',
    pages: ['profile'],
    when: () => hasCloud && isLoggedIn() && canName(),
    steps: [
      {
        to: '/profile',
        at: 'own-title',
        title: 'A title of your own',
        text: 'You were here from day one, so you can make one up here. Click it again to change it.',
      },
    ],
  },
  {
    id: 'people',
    title: 'Follow a friend',
    group: 'Friends and accounts',
    words: 'people add user find follow online',
    pages: ['people', 'profile'],
    when: () => hasCloud && isLoggedIn(),
    steps: [
      {
        to: '/people',
        at: 'search',
        title: 'Type their username',
        text: 'Here the search looks for people. They have to have a public profile.',
      },
      {
        at: 'person',
        title: 'Follow them',
        text: 'If they follow you too, you are friends. Then you can chat and recommend titles.',
      },
    ],
  },
  {
    id: 'recommend',
    title: 'Recommend a title',
    group: 'Friends and accounts',
    words: 'share send suggest friend message note',
    pages: ['anime', 'manga', 'chat'],
    when: () => hasCloud && hasFriends() && canBrowse(),
    steps: [
      {
        open: 'new',
        at: 'recommend',
        title: 'Recommend',
        text: 'Choose who it is for, and add a message if you like. They see it in their library and get a notification.',
      },
    ],
  },
  {
    id: 'together',
    title: 'Watch or read together',
    group: 'Friends and accounts',
    words:
      'party sync same time friend invite group room with vote leader control',
    pages: ['anime', 'manga', 'player', 'reader', 'people'],
    when: () => hasCloud && hasFriends() && canBrowse(),
    steps: [
      {
        open: 'new',
        at: 'chapters',
        title: 'Open an episode or a chapter',
        text: 'Together is at the bottom edge there. Press it, and then Invite beside a friend.',
      },
      {
        at: 'bell',
        title: 'They get a notification',
        text: 'It brings them to where you are. Then choose under Together who is in control: everyone, only you, or by vote.',
      },
    ],
  },
  {
    id: 'chat',
    title: 'Write to someone',
    group: 'Friends and accounts',
    words: 'message chat talk global everyone private',
    pages: ['chat', 'people'],
    when: () => hasCloud && isLoggedIn(),
    steps: [
      {
        to: '/chat',
        at: 'chats',
        title: 'Who you write to',
        text: 'Everyone is one room for all. Each of your friends has one that only the two of you see.',
      },
      {
        at: 'composer',
        title: 'Write here',
        text: 'Enter sends it. Shift and Enter starts a new line.',
      },
    ],
  },
  {
    id: 'reply',
    title: 'Reply to a message',
    group: 'Friends and accounts',
    words: 'answer quote respond chat talk everyone',
    pages: ['chat'],
    when: () => hasCloud && isLoggedIn(),
    steps: [
      { to: '/chat', ...answer },
      {
        at: 'composer',
        title: 'Write your reply',
        text: 'The message you answer is over the field while you write. Press Esc, or the arrow again, to leave it.',
      },
    ],
  },
  {
    id: 'mention',
    title: 'Mention someone',
    group: 'Friends and accounts',
    words: 'tag ping at chat notify everyone',
    pages: ['chat'],
    when: () => hasCloud && isLoggedIn(),
    steps: [
      {
        to: '/chat',
        at: 'composer',
        title: 'Type @ and a name',
        text: 'Choose who you mean from the list that opens, up to five people. They get a notification.',
      },
    ],
  },
];

export const offered = () => howTos.filter(({ when }) => !when || when());

/** What the ? shows of a page; those that aren't there are left out */
export const pageTours: Partial<Record<PageKind, Step[]>> = {
  library: [
    {
      at: 'continue',
      title: 'Where you left off',
      text: 'The last thing you opened comes first. The covers beside it are the others.',
    },
    {
      at: 'categories',
      title: 'Your categories',
      text: 'Point at one to open it. Drag covers onto one to add them.',
    },
    {
      at: 'title',
      title: 'One of your titles',
      text: 'It says how far you are. Right click it for everything you can do with it.',
    },
    {
      at: 'order',
      title: 'In your order',
      text: 'By when you opened or added them, or by name.',
    },
    search,
  ],
  category: [
    {
      at: 'category-edit',
      title: 'Change it',
      text: 'Its name and what is in it. Nothing in your library is lost when you take a title out.',
    },
    {
      at: 'title',
      title: 'One of its titles',
      text: 'Right click it to take it out again.',
    },
    {
      ...search,
      title: 'Search in it',
      text: 'Here the search looks in this category.',
    },
  ],
  source: [
    {
      at: 'featured',
      title: 'What many like',
      text: 'It moves on by itself. The arrows go faster.',
    },
    genres,
    {
      at: 'card',
      title: 'Any cover',
      text: 'A click opens it, and a right click says what it is about.',
    },
    {
      ...search,
      title: 'Search this source',
      text: 'Press / and type a name. To look somewhere else, type / once more.',
    },
  ],
  anime: [watch, keepIt, episodes, markEpisodes, related],
  manga: [
    read,
    keepIt,
    {
      at: 'download',
      title: 'Read without a connection',
      text: 'Chapters you download open without the internet.',
    },
    chapters,
    related,
  ],
  calendar: [
    {
      at: 'calendar',
      title: 'Your week',
      text: 'The anime in your library that still get episodes, in your own time.',
    },
    {
      at: 'week',
      title: 'Look further ahead',
      text: 'The arrows go up to three weeks on.',
    },
  ],
  people: [
    {
      at: 'people-login',
      title: 'You need an account',
      text: 'Profiles are only shown to people who have one. Yours stays private.',
    },
    {
      ...search,
      title: 'Find someone',
      text: 'Type a username or a name. They have to have a public profile.',
    },
    {
      at: 'person',
      title: 'Follow them',
      text: 'If they follow you too, you are friends. Then you can chat and recommend titles.',
    },
  ],
  chat: [
    {
      at: 'chat-login',
      title: 'You need an account',
      text: 'Chat is for people who are logged in.',
    },
    {
      at: 'chats',
      title: 'Who you write to',
      text: 'Everyone is one room for all. Each of your friends has one that only the two of you see.',
    },
    answer,
    {
      at: 'composer',
      title: 'Write here',
      text: 'Enter sends it, Shift and Enter starts a new line. In Everyone you can type @ and a name to mention someone.',
    },
  ],
  profile: [
    {
      at: 'edit-profile',
      title: 'Make it yours',
      text: 'Your name, a few words, a picture and a banner. They can move, too.',
    },
    {
      at: 'make-public',
      title: 'Show it to others',
      text: 'It is private until you make it public, and you choose what is on it.',
    },
    {
      at: 'totals',
      title: 'All of it added up',
      text: 'It counts what you watch and read in Reimi.',
    },
  ],
  downloads: [
    {
      at: 'downloads',
      title: 'What opens offline',
      text: 'Chapters you downloaded are kept here. Download is over the chapters on a title’s page.',
    },
    {
      at: 'downloaded',
      title: 'Go on reading',
      text: 'This works without the internet. The button beside it removes chapters again.',
    },
  ],
  settings: [
    {
      at: 'settings-sections',
      title: 'All settings',
      text: 'What is changed the most comes first. Changes count right away.',
    },
    {
      to: '/settings?to=guide',
      at: 'how-tos',
      title: 'How to do things',
      text: 'Read the steps, or have them shown to you on the real page.',
    },
  ],
  search: [
    {
      at: 'card',
      title: 'Any cover',
      text: 'A click opens it, and a right click says what it is about.',
    },
    scope,
  ],
  reader: [
    {
      at: 'bar-chapters',
      title: 'At the bottom edge',
      text: 'Move the pointer there for these. Chapters goes to another one.',
    },
    {
      at: 'bar-zoom',
      title: 'Larger or smaller',
      text: 'Holding Ctrl and turning the wheel does it too.',
    },
    {
      at: 'bar-place',
      title: 'Where you are',
      text: 'Click anywhere on it to jump there. Its edge and direction can be changed in the settings.',
    },
    {
      at: 'bar-together',
      title: 'With friends',
      text: 'Invite them here to see where they are, turn the pages together and talk.',
    },
    {
      at: '[data-settings]',
      title: 'How it looks, and the shortcuts',
      text: 'A right click anywhere opens this as well.',
    },
  ],
  player: [
    {
      at: 'bar-time',
      title: 'Jump anywhere',
      text: 'Point at it to see that moment first. Move the pointer to the bottom edge to bring it up.',
    },
    {
      at: 'bar-episodes',
      title: 'Another episode',
      text: 'All of them are in this list, with how far you are.',
    },
    {
      at: 'bar-together',
      title: 'With friends',
      text: 'Invite them here. It plays at the same moment for everyone, and you choose who is in control.',
    },
    {
      at: 'bar-mini',
      title: 'Go on in a corner',
      text: 'The episode keeps playing small while you look around. Click it to come back.',
    },
    {
      at: '[data-settings]',
      title: 'Audio, subtitles, speed and shortcuts',
      text: 'A right click anywhere opens this as well.',
    },
  ],
};

export type Stop = {
  name: string;
  /** Who does it: you, or Reimi by itself */
  by: string;
  text: string;
  /** What comes of it */
  then: string;
  page: () => string;
  howTo: string;
};

/** From the first look to telling a friend, as books on a shelf */
export const story = (): Stop[] => [
  {
    name: 'Find',
    by: 'You look around',
    text: 'Open a source in the sidebar, or press / and type a name.',
    then: 'A right click on a cover says what it is about.',
    page: toSource,
    howTo: 'search',
  },
  {
    name: 'Keep',
    by: 'You choose what stays',
    text: 'Add to library is on the page of every title.',
    then: 'It waits in your library, sorted into categories if you like.',
    page: () => '/',
    howTo: 'keep',
  },
  {
    name: 'Watch',
    by: 'You press start',
    text: 'Start watching opens the first episode in the best quality that works.',
    then: 'What you finish is marked, on AniList too if you link it.',
    page: () => `/${sourceToWatch() || firstSource()}`,
    howTo: 'watch',
  },
  {
    name: 'Read',
    by: 'You turn the pages',
    text: 'Manga and novels open where you stopped, page for page.',
    then: 'After an anime, its page can take you to the right chapter of the manga.',
    page: () => `/${sourceToRead() || firstSource()}`,
    howTo: 'read',
  },
  {
    name: 'Go on',
    by: 'Reimi remembers',
    text: 'Everything you stopped in the middle of is at the top of your library.',
    then: 'The bell tells you when something new comes out.',
    page: () => '/',
    howTo: 'notifications',
  },
  ...(hasCloud
    ? [
        {
          name: 'Share',
          by: 'You and your friends',
          text: 'Log in, make your profile public and follow each other.',
          then: 'You see what they watch, recommend titles and chat.',
          page: () => '/people',
          howTo: 'public',
        },
      ]
    : []),
];

/** Of those who begin; each is done once it really is */
export type First = { name: string; howTo: string; done: boolean };

export const firstSteps = ({
  kept,
  started,
  sorted,
}: {
  kept: boolean;
  started: boolean;
  sorted: boolean;
}): First[] => [
  { name: 'Add a title to your library', howTo: 'keep', done: kept },
  {
    name: 'Watch or read something',
    howTo: canWatch() ? 'watch' : 'read',
    done: started,
  },
  { name: 'Make a category', howTo: 'category', done: sorted },
  ...(hasCloud
    ? [{ name: 'Log in to Reimi', howTo: 'account', done: isLoggedIn() }]
    : []),
  { name: 'Link your AniList', howTo: 'anilist', done: !!account.get() },
];
