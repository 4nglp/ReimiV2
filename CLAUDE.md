# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Reimi is an Electron + React desktop app for streaming Arabic-subtitled anime and reading Arabic manga and novels. It has no backend: everything is scraped live from third-party sites. It is built on electron-react-boilerplate, and `README.md` and `CHANGELOG.md` are still the boilerplate's, not this app's.

## Commands

```bash
npm install             # postinstall also builds the dev DLL into .erb/dll
npm start               # dev app: webpack-dev-server with HMR, plus electronmon for the main process
npm run build           # production main + renderer bundles into release/app/dist
npm run package         # build + electron-builder installer into release/build
npx tsc --noEmit        # typecheck
npm run lint            # see below
npm test                # jest; needs `npm run build` first
npx jest src/__tests__/App.test.tsx -t "should render"   # single test
```

`package.json` requires Node >= 24 and npm >= 11 (`devEngines`).

The checks do not pass on a clean tree, so compare against the baseline rather than expecting green:

- **tsc**: existing errors in `src/main/main.ts` (mostly implicit `any`), plus a few in `ext/anime3rb` and `ext/comick`. Webpack runs with `TS_NODE_TRANSPILE_ONLY`, so type errors do not show up in `npm start` or `npm run build`.
- **lint**: `npm run lint` crashes because `webpack.config.base.ts` imports `dependencies` from `release/app/package.json`, which has none. Setting `TS_NODE_TRANSPILE_ONLY=true` in the environment gets past it and reports the real problems (over 100 existing).
- **jest**: `App.test.tsx` imports `App`, which fails on `swiper`'s ESM build (`node_modules` is not transformed). `check-build-exists.ts` also aborts the run if the production bundles are missing.

## Architecture

### Scraping happens in the renderer

`src/renderer/ext/<source>/index.ts` holds one module per site ("ext" = extension). Each exports async functions that `fetch` a page, parse it with `DOMParser`, and return plain objects. This only works because `main.ts` creates the window with `webSecurity: false`, which disables CORS; don't turn it back on.

- When a source breaks, the usual causes are its `baseURL` (these domains move often) or its CSS selectors.
- Renderer `fetch` cannot set headers such as `Referer`. If a host needs one, add it in `onBeforeSendHeaders` in `main.ts`, as is done for `mp4upload.com`.
- `path` in returned objects is the last URL segment (slug), not a full URL. It is used as the route param and passed back to the scraper.
- 3asq lives at `3asq.online`. Its chapter list is paginated and loaded by POST, and a redirect turns that POST into a GET, so `baseURL` must be the current domain. Some chapters are listed while their images are 404 on the site's own server; the reader reports those as missing.

- Despair (`despair-world.com`) has no HTML to scrape: `ext/despair-manga` reads the site's own JSON. One request returns the whole catalogue (cached for 10 minutes and shared by every screen), a second one a chapter's pages. A few chapters are marked `is_free: false` there, but the site opens them for everyone, so ignore it.

### Starting up

- `index.ejs` holds the opening animation (the logo draws itself, then its triangle opens onto the app), so it is on screen before the bundle has loaded. `lib/splash.ts` ends it once `App` is mounted. Only transforms and opacity move in it (the opening is three black sheets sliding apart), which keeps it smooth while the app loads; animating a `clip-path` stuttered.
- `lib/warm.ts` waits for the animation to end, then loads every source's page in the background, under the same `load` keys as the pages use; change them together. `lib/load.ts` keeps those pages in `'homes'`, so after a restart they show what they had last while the new one loads (`recall`), and say so if it can't be (`outdated`, `Outdated`).
- `main/dns.ts` finds sites through Cloudflare's or Google's encrypted DNS: providers' own took 5 to 25 seconds for the smaller sites. Electron's "automatic" mode doesn't help, only "secure", which has no fallback, so `check` turns it off where they are blocked.

### Manga and anime

- **Manga** (`pages/manga`, `components/manga`, `components/reader`) is generic over the `:s` route param. `sources/manga.ts` is the registry: each entry in `sites` adapts one `ext` module to the shared types in `types.ts` (`MangaEntry`, `MangaDetails`, `ChapterPages`). Adding a source means one entry there; the pages, search and sidebar read from it. The param for `ext/despair-manga` is `despair`.
- **Novels** are a manga source whose chapters are text: `despair-novels` in `sources/manga.ts`, marked `novel`, with the same routes and pages (`/despair-novels/manga/:m`), out of the same catalogue as Despair's manga. `isNovel` tells one from a source, key or route. Its `ChapterPages` have `text` (paragraphs) instead of pages. Chapters that are PDFs (`is_raw_pdf`) are left out, and so are novels with nothing else. Most have only an Arabic title on the site, so `ext/despair-manga/novels.ts` lists by hand what they are called in English, which AniList entry is theirs and their published cover (the site's own follows after a `#`, for when it doesn't load); add new ones there, and raise `VERSION` in `lib/scenes.ts` and `lib/art.ts`, or what is saved stays as it was for a week. `withNovels` takes the banner, description and genres from it, but the score, year and author only when it is the novel itself and not its manga or anime. Without an entry the site's own Arabic is kept. Nothing read is sent to AniList (`chapters` in `lib/tracking.ts`).
- **Kolnovel** (`ext/kolnovel`) is a novels source too, scraped. Latest updates and search share one kind of card, in Arabic; the English name is only on a novel's own page, so the banner asks for those of its ten. It has the home page's ranking by reads, as `?order=popular` is shuffled on every request. Those that are in Despair's `novels.ts` too take everything from there (`novelCalled`). For the others AniList is searched by that name (`names`, `findNovels`), novels first and their manga otherwise, and only nearly equal names count. The site lists 24 chapters a page and some novels have over 6000: `allRows` asks for them from the oldest on, six at a time as the site's own page does (a request for everything at once is refused), and keeps full pages for a week in `'chapter lists'`. `chapters` in `sites` is for such a source: the page shows `about` while they load. A chapter's path is its number on the site (`?p=`), because its addresses have letters the site can change. Chapters that are only pictures open in the page reader. `src/__tests__/kolnovel.test.ts` covers the list and the text.
- **Anime** is Animerco and Shahiid: `ext/animerco` and `ext/shahiid` scrape, `sources/anime.ts` adds AniList and is what the pages (`pages/animerco`, for both) and the player use, and the cards are in `components/anime`. The player is `pages/animerco/Mp4.tsx` at `/es/:t` (movies at `/es/movies/:t`). A series with one season shows that season's page directly. The site links to thumbnails, so `lib/pictures.ts` (`sharp`) asks TMDB for the same picture in a larger size; the site's own follows after a `#` and `Cover` falls back to it. Anime4up was removed in December 2026: its site refuses to give other apps the video address.
- Animerco puts the address of each server's embed in the episode page (`data-embed-url`). `getCopies` lists the ones the player can open (Mp4upload, ok.ru and Vidmoly), best quality first; the player starts the first that still works and lists the rest in its settings (also on right click). `lib/videoHosts.ts` turns an embed into a video file: add a host there and to `hosts` in `ext/animerco`, if its video plays without faked headers. Test that from inside the app: Uqload, for one, refuses Reimi ("restricted for this domain") but not a script. Vidmoly gives a stream (`.m3u8`), which `components/player/Video` plays with `hls.js`; use that component for every video. ok.ru gives each connection only about 2 Mbit/s, less than 1080p takes, so its stream is used instead of its file and marked `IN_PARALLEL`: `lib/piecesAhead.ts` then brings the pieces in parts over five connections, those needed first before the others (`src/__tests__/piecesAhead.test.ts`). Mp4upload's files are marked too: an opening can take 8 Mbit/s where the episode averages 2, and one connection gives 2.5 to 15. A file can't be put together in the page, so `main/videoFile.ts` does it, behind `reimi-video://file/?of=<address>`, and keeps up to 64 MB ahead for such scenes (`src/__tests__/videoFile.test.ts`). It asks with `no-store`, as the cache lets only one request at a time have the same address. Mega comes last because its files are encrypted: hosts marked `embed` open in their own player in an iframe, with our bar above it (no resume, shortcuts or speed). `megaPlayer` asks Mega's API first whether the file still exists. Old copies are often removed everywhere, so the player links to the site then.
- Shahiid lists 20 episodes a page (`?epp=`); `allListed` fetches them all, ten at a time, and keeps the full pages of long lists (`'long lists'`) for a week. Specials and OVAs have `special-1` or `ova-1` for a number (`labelOf`).
- On Shahiid every season is a title of its own (`/shahiid/seasons/:a`), and so is a movie (`/shahiid/movies/:a`). Its episodes' paths are `shahiid:<number>:<slug>`, which is how the player's addresses and `watching` tell them from Animerco's; `sources/anime.ts` picks the site by it. The number is in the path because the site cuts long slugs off before it. Names and pictures of episodes are ani.zip's; half of the new ones have none there, so `lib/stills.ts` (`useStill`, and `Still` around `Cover`) takes the frame Lulustream or Mp4upload keeps of each file. It looks them up only for what is on screen, six at a time, and keeps them in `'stills'`. Most of its servers are inside Megamax, which gives its list to a second request made as its own page makes it (`mirrorsOf`). Of those, Mp4upload and Lulustream play here, and ok.ru beside them; Mp4upload's older copies are gone, Lulustream's are not. Megamax checks its copies when an episode is opened and uploads removed ones again within a minute or so, so when none plays the player keeps looking for two minutes (`renews`, `waitForNew`). Mixdrop refuses, Fileserve and Krakenfiles had nothing left, and the others show no video address.
- The player's parts are in `components/player`. Its controls follow the reader's rule: the title shows only near the top edge and the bar near the bottom, or both while paused. The preview over the timeline is a second `<video>` of the same file, created on first hover. `lib/skipTimes.ts` gets intro and credits times from aniskip.com by MyAnimeList number and episode; many new anime have none. Episodes replace each other in history, so Back leaves the player, and leaving fullscreen with Esc does too (`F` stays).

`lekmanga` has routes but no sidebar link. `ext/comick` (site shut down) and `ext/anime3rb` are not wired in.

Links to the player and the reader bring an `Opening` (`types.ts`) as router state: title, cover and picture from the page before, so the loading screen has them at once.

### AniList

`lib/anilist.ts` looks series up by title for descriptions, banners, credits, genres, status, type, score, years and total chapters; covers stay the source's own. A source opts in with `anilist: true` in `sources/manga.ts` (3asq and Despair). Titles are matched by similarity, so add wrong matches to `notListed`. AniList's search needs the words split as it has them, so a miss is tried again with the first four.

For anime, `lib/anilistAnime.ts` finds seasons by the MyAnimeList number linked on their page: exact, and one request for any number of them. Shahiid's older pages have no number and show the manga's or novel's cover, so `findListed` finds those by name, only among anime, and takes AniList's poster. Only the same name will do (`pickSeason`, `src/__tests__/anilistAnime.test.ts`), as the number found is also used for tracking. Entries that share a number (Steel Ball Run's stages) are put `together`. Animerco's movies have no number and are matched by name; Shahiid's older ones by name and year (`findMovieOf`). Names of episodes are AniList's and, where it has none, ani.zip's (`namesFrom`), on both sites.

AniList allows 30 lookups a minute and every title in a batched query counts, so only the banners and the details pages use it, not list rows. Matches are kept in `localStorage` for a week. If AniList refuses, the screen still loads and the result is not cached (`markIncomplete`), so the next visit tries again.

**The account**: `lib/account.ts` logs in (Settings): AniList's page gives a token to paste, kept in `'anilist account'` and sent to AniList only. `lib/tracking.ts` (`useTracking`, mounted once in `App`) sees what is added to `read` and `watched`, whoever adds it, and puts the title in a queue (`'anilist waiting'`), so new ways to finish something need nothing here. After 9 seconds, long enough to undo a mark, it looks up how far one is (`reached`: up to the first gap) and sends it, one title every 5 seconds. Nothing goes down there and what is completed isn't touched (`changeFor`). Manga are found by `anilistId`, anime by MyAnimeList number; `divide` handles seasons numbered on from the one before and those AniList has in parts. `src/__tests__/tracking.test.ts` covers the rules. Test it with a stand-in for `fetch`, never with a real account.

**The profile**: `pages/Profile.tsx` at `/profile` (the name at the bottom of the sidebar) shows the account's banner, bio, lists, favorites, statistics and activity. `lib/profile.ts` asks for it in two requests, plus one per 25 favorites up to four pages; a list that has ended repeats itself on further pages, so repeats are dropped. AniList doesn't know where a title is here, so `useTitleMenu` searches a source for its first words (`searchTermOf`). The manga sites use Japanese, English or other names, so there `lib/findManga.ts` tries all that AniList has (`?also=` on the search page), the closest first; characters, staff and studios open on AniList. `src/__tests__/profile.test.ts` covers the text handling.

### Library and Continue

`lib/continue.ts` turns `progress` and `watching` into one shape (`Going`) for the Continue lists, and tells the library how far each title is (`usePlaces`). A finished chapter or episode counts as the one after it (`readNext`, `upNext`), which is why the reader and the player save `next`.

`lib/marks.ts` is what is read or watched. Any set of chapters or episodes can be marked, and gaps stay. Finishing one (`finish`) takes everything before it along. An episode is finished at 80% (it still resumes there until 90%), a chapter when one goes on from its last page (`isRead`): reaching that page isn't enough. A cover says "Completed" instead of "Caught up" when nothing is left out and no more is coming: `ended` is how many there are, kept only for a finished series that the site has as a whole (`endedAt`). The place to continue from follows (`follow`): on when the one to continue with is marked, back when the last one opened is unmarked. Use it for every change to `read` and `watched`; each mark returns an `undo`. `useMarks` is the interface to it on the details pages: the right click menu, the range bar (also Shift and click) and the menu for all. `useRefreshed` looks for new chapters and episodes, once per series while the app is open. `src/__tests__/marks.test.ts` covers the rules.

**Categories**: `lib/categories.ts` holds every change to them (names are unique whatever their capitals; deleting returns an undo), with `src/__tests__/categories.test.ts`. `components/categories` has the library's `Showcase`, the header of a category's page, the windows (`dialogs.ts` opens them from anywhere, `CategoryDialogs` is mounted once in `App`) and `useDrop`, which lets covers be dragged onto a category in the sidebar or the showcase. `useSort` is for dragging the categories themselves into order: both lists show the new order while it is dragged, and Escape puts it back. `EditDialog` is for new and old ones alike: name and titles together. A category's page shows wide artwork of one of its titles: `lib/art.ts` (`useArt`) finds it, the last opened title's is used, and `BannerDialog` pins another. Without any it shows the cover. `Showcase` is a shelf: one category is open with its artwork and titles, the others are spines that open when pointed at; its titles (`Books`) are books lying on each other, the open one on top: those after it show their right part, those before it their left. They stay in place: opening one moves what is cut off them (`clip-path`) and lifts it for a moment. `lib/shelf.ts` works out the widths and places (`src/__tests__/shelf.test.ts`); the elements keep their order while one is dragged and only move by `transform`. `Fan` arranges one, two or three covers and never draws empty ones.

**Posters**: any title's can be changed, on its page (pointing at the poster) or from its menu in the library. `lib/posters.ts` keeps the choice by path, apart from the source's own: `posterURL` and `coverURL` in what is saved and in an `Opening` are always the source's, and `usePosters` (or `useCovers` for titles in the library) puts the chosen one over it where it is shown. Do that for every new place that shows a cover. An anime can have two pages, so its season's and its series' are both looked at. `components/PosterDialog.tsx` is the window (`changePoster` opens it); `lib/posterSearch.ts` finds others on AniList and Kitsu (MangaDex has the volumes' covers, but answers the app with a bot check). A link works too, and a picture from the computer: `main/posters.ts` keeps that one in the app's data folder and serves it as `reimi-poster://`. `src/__tests__/posters.test.ts` covers the rules.

`components/banner` is the wide banner of the library and of the sources' pages. `Featured` (the sources' popular series) moves on every 5 seconds, when the line on the open cover is full (`.roll`), and waits while a button is pointed at; `Continue` never does. The library's pictures, facts and logos come from `lib/scenes.ts`, for the open series and the next one only, and are kept for a week. Logos and large artwork are TheTVDB's, through ani.zip (`lib/artwork.ts`, no key), by MyAnimeList number; a manga shows its own AniList banner, although it is nearly always a thin strip, with the logo of its anime (`animeId`, from AniList's relations), whose artwork is only for manga without a banner. TheTVDB's pictures are the whole series', so a later season or a movie (`shared`) shows its own before them, Kitsu's first: a large picture matters more than showing the same one as the anime's page. `widePictures` decides that for every banner. Without any picture the cover is shown large on the right (`largeCoverURL`). Raise `VERSION` there when what is kept changes; the sources' pages show theirs as a `ContinueRow` of covers. Its card (`ProgressCard` in `GoingCard.tsx`) is the library's too.

### State

There is no database. `lib/store.ts` wraps `localStorage` keys in stores that components subscribe to; go through it rather than calling `localStorage`, or the UI won't update.

- `'all series'` (`library`): array of `{ title, posterURL, path, categories? }`, where `path` is a full in-app route such as `/3asq/manga/<slug>`.
- `'categories'` (`categories`): array of names.
- `'category banners'` (`banners`): the artwork chosen per category; `lib/categories.ts` keeps it in step with renames and deletions.
- `'posters'` (`posters`): the posters chosen over the sources' own, by path.
- `'art'` (`art`): the wide pictures of each title in the library, by path, for a week.
- `'reading progress'` (`progress`): keyed `<source>/<manga>`; last chapter and page, the chapter after it, and the chapters read.
- `'watch progress'` (`watching`): keyed `animes/<series>` or `movies/<movie>` for Animerco, `shahiid/seasons/<season>` or `shahiid/movies/<movie>` for Shahiid; last episode and position, and the episodes watched. Written by the player through `lib/watching.ts`; paths are kept decoded.
- `'anilist'` (`anilistMatches`) and `'anilist anime'` (`animeMatches`): AniList's answer per title or MyAnimeList number, `null` when it has none.
- `'anilist account'` (`account`), `'anilist waiting'` (`waiting`) and `'anilist sent'` (`sent`): who is logged in, what is still to be sent, and the last updates.
- `'chapter lists'` (`chapterLists`): the full pages of long chapter lists on Kolnovel, by novel.
- `'scenes'` (`scenes`): what the Continue banner shows for each series.
- `'homes'` (`homes`): the last banner and first page of each source, by `load` key. Read it through `lib/load.ts`.
- `'reader settings'` (`prefs`): view mode, fit, direction, strip zoom, fullscreen, the order of the lists, the player's volume, speed and fullscreen, and whether Discord and AniList are told.

`lib/load.ts` is a 10-minute in-memory cache for scraped data (`useLoad`), which is what makes going back instant. Only the sources' own pages outlive it.

Routing uses `MemoryRouter`, so there is no URL to inspect or deep-link to. `App.tsx` restores scroll position per history entry; the scrolling element is `main`, not the window. `lib/history.ts` keeps track of the pages for the back and forward arrows, Alt with the arrow keys, and the side buttons of a mouse. `useGoToSeries` there is B in the reader and the player: to the series' page, without having it in history twice. Navigate with `state: { keepScroll: true }` to stay in place, as the page numbers under Latest updates and Latest episodes do (`lib/pages.ts`, `usePages`).

### Main process and IPC

`preload.ts` exposes `window.electron` (boilerplate) and `window.electronAPI.downloadChapter`, which calls the `download-chapter` handler in `main.ts` to save a chapter's pages to `Downloads/Reimi downloads/<manga>/<chapter>`. It is a prototype: no UI calls it, `electronAPI` is not declared in `preload.d.ts`, and the Downloads and Settings pages are placeholders.

### Discord

`main/discord.ts` talks to the Discord app over its local socket, without a package: it waits for Discord to be opened, reconnects, and sends at most one update every 4 seconds. `DISCORD_ID` in `main.ts` is the application's ID; while it is empty nothing is sent. In `lib/discord.ts`, `useDiscordStatus` (mounted once in `App`) sends what every screen shows: `screenAt` reads it from the address, so a new page needs an entry there, and `useDiscord` is for screens that know more (the player, the reader and `TitlePage`). The logo is the application's icon on Discord's developer page, looked up by `main/discord.ts`; covers have it in their corner. `prefs.discord` is the switch in Settings.

### Reader

`ChapterLoading` and `ChapterEnd` share `ChapterCard`, so the cover and text stay put between chapters. `lib/chapterImages.ts` downloads every page of a chapter to blob URLs, and `pages/manga/Read.tsx` shows `ChapterLoading` until all have settled, so no page is ever waited for. This is deliberate; don't go back to loading pages as they are reached. Once reading starts, the next chapter is downloaded the same way in the background. At most three chapters are kept in memory.

Controls show only where the pointer is (`edgeAt` in `Read.tsx`): the title near the top edge, the buttons near the bottom. They are the video player's (`components/ui/Bar.tsx`), so change both together. The settings panel (also on right click) is `components/ui/Panel.tsx` in both; keep its shortcut list in step with the keys. Zoom belongs to the view: `StripView` keeps its own in `prefs` and holds the page under the pointer still, `PagedView` starts at 100%. Moving the mouse over the page shows nothing. The page bar (`Scrubber`) is always visible in its own strip under the page (`STRIP`), so it never covers it; the loading screen uses the same strip.

Novels open in `pages/manga/TextReader.tsx`, which `Read.tsx` shows instead when a chapter has `text`; what both readers share is in `components/reader/useControls.ts`. Its pages are the paragraphs, so the saved place is the same at any size, and it is shown as a percentage (`percent`) everywhere. The last page is reached when the end is in sight; the chapter is read once one goes on from it or scrolls to the card after it. `TextView` holds the words at the top still when the size, spacing or width changes. `lib/novelText.ts` (`readable`) tidies the text: about 400 of Despair's chapters hold their own text many times over, others begin with their title or have ornaments between scenes. `src/__tests__/novelText.test.ts` covers the rules.

### UI conventions

- The interface is English, left to right, dark only, and black and white: the covers are the only color. A word has no icon beside it, anywhere but AniList's and Discord's logos in Settings, and states are words too ("Read", "Watched"). Icons are only for controls that have no word: back, forward, close, clear, more, add, arrows, fullscreen, zoom, play, volume and the 5 second jumps, each with an `aria-label`. They come from `components/ui/icons.tsx` (paths copied from MingCute; the logos from Simple Icons). AniList's logo alone is the button to a title's page there (`anilistURL` on `TitlePage`); a novel known by its anime's number needs `anilistKind` in `novels.ts`.
- Nothing Arabic is shown except chapter names (and titles, as published). `lib/english.ts` translates status, genres and dates for every manga source, and drops what stays Arabic on sources that use AniList.
- Wrap scraped text in `<bdi>`, or `dir="auto"` for paragraphs.
- Colors are tokens defined in `App.css` and named in `tailwind.config.js`. Filled buttons are `ink` with `paper` text. `action` is a gray for the older anime screens, which put white text on their buttons; Tailwind's `gray` and `slate` are remapped to neutrals for them too.
- `say` and `sayUndo` (`components/ui/Toast.tsx`) show a message from anywhere; it stays while the page changes. `lib/signal.ts` is for such shared values that aren't kept.
- Menus, panels, toasts and suggestions share `.float` (black, blurring what is behind) and `.pop` (motion). `Menu` closes with a transition, so its items are frozen while it does. An item with `hold` has to be held down, for what takes something away; follow it with an undo rather than asking first. The button that opens one has `data-menu` and `aria-expanded`, which lights it.
- Shared pieces: `.btn`, `.field`, `.skeleton`, and `.covers` (a grid of covers, or one line with `Row`) in `App.css`; `Cover`, `Dialog`, `Menu`, `Segmented`, `Switch` (on or off), `LoadError` in `components/ui`; `TitlePage` (with `About`) for the manga and anime details pages.
- Fonts are bundled through `@fontsource` packages imported in `index.tsx`, except Cairo (Arabic), which `App.css` declares itself so it can be scaled to match Poppins. They are devDependencies because everything in `dependencies` is built into the dev DLL.
- `TopBar` floats over `main`, which is padded to clear it; banners use `-mt-16` to reach behind it. It owns search: a source's pages search that source, every other page the library (`LibrarySearch`), which filters `pages/Library.tsx` through its `?q=`.
- `lib/reorder.ts` (`useReorder`) animates rows to their new places when a list is sorted.
- Page turns and other keyboard actions are deliberately not animated.
- Reader shortcuts use physical keys (`e.code`), so they work with an Arabic layout.

### Dependencies

This uses the boilerplate's two-`package.json` structure: native modules go in `release/app/package.json`, everything else in the root one. The app version is in both files.
