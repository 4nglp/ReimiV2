import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  MemoryRouter as Router,
  Routes,
  Route,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router-dom';
import './App.css';

import Library from './pages/Library';
import Watch from './pages/animerco/Watch';
import Downloads from './pages/Downloads';
import Settings from './pages/Settings';
import Calendar from './pages/Calendar';
import Chat from './pages/Chat';
import People from './pages/People';
import YearPage from './pages/Year';
import Person from './pages/Person';
import TogetherPage from './pages/Together';
import Profile from './pages/Profile';
import AnimeHome from './pages/animerco/AnimeRco';
import CategoryDialogs from './components/categories/CategoryDialogs';
import BringIn from './components/BringIn';
import MoveDialog from './components/MoveDialog';
import PosterDialog from './components/PosterDialog';
import {
  NeedsConnection,
  stopAtOffline,
  useConnection,
} from './components/Offline';
import Alerts from './components/Alerts';
import PlayerHost from './components/player/PlayerHost';
import { useHelpKey } from './components/guide/Help';
import OwnTitle from './components/profile/OwnTitle';
import Invite from './components/guide/Invite';
import Tour from './components/guide/Tour';
import SideBar from './components/SideBar';
import Toast from './components/ui/Toast';
import WhatsNew from './components/WhatsNew';
import Welcome from './components/welcome/Welcome';
import { useDiscordStatus } from './lib/discord';
import { resumeDownloads } from './lib/downloads';
import { useEntryLinks } from './lib/entryLink';
import { useChats } from './lib/chat';
import { useCircle } from './lib/circle';
import { usePublicPage } from './lib/people';
import { useSystemNotices } from './lib/systemNotices';
import { useNews } from './lib/news';
import { useCatchingUp } from './lib/bringIn';
import { useReleases } from './lib/releases';
import { usePresence } from './lib/presence';
import { useSync } from './lib/sync';
import { firstAddresses, useAddresses } from './lib/addresses';
import { useTogether } from './lib/together';
import { useTracking } from './lib/tracking';
import { useUpdates } from './lib/updates';
import { YEAR_PATH, useYear } from './lib/year';
import { useTrail } from './lib/history';
import leaveSplash from './lib/splash';
import { welcome, whenWelcomed } from './lib/welcome';
import { whenOnline } from './lib/online';
import keepPictures from './lib/savedPictures';
import warmSources from './lib/warm';
import { Message } from './components/ui/States';
import TopBar from './components/TopBar';
import Everywhere from './pages/Search';
import SearchPage from './pages/animerco/AnimeRcoSearchResults';
import Animes from './pages/animerco/Animes';
import Movies from './pages/animerco/Movies';
import Seasons, { TitleOf } from './pages/animerco/Season';
import SeriesPage from './pages/animerco/Series';
import Home from './pages/manga/Home';
import Details from './pages/manga/Details';
import Read from './pages/manga/Read';
import Testing from './pages/Testing';
import SearchPageManga from './pages/manga/Search';

/** Keeps each history entry's scroll position so going back lands in place. */
function useScrollMemory() {
  const { key, state } = useLocation();
  const keepScroll = !!state?.keepScroll;
  const type = useNavigationType();
  const ref = useRef<HTMLElement>(null);
  const positions = useRef(new Map<string, number>());
  const [scrolled, setScrolled] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (type === 'POP') el.scrollTop = positions.current.get(key) ?? 0;
    else if (!keepScroll) el.scrollTop = 0;
    positions.current.set(key, el.scrollTop);
    const save = () => {
      positions.current.set(key, el.scrollTop);
      setScrolled(el.scrollTop > 8);
    };
    setScrolled(el.scrollTop > 8);
    el.addEventListener('scroll', save, { passive: true });
    return () => el.removeEventListener('scroll', save);
  }, [key, type, keepScroll]);

  return [ref, scrolled] as const;
}

function AppRoutes() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [main, scrolled] = useScrollMemory();
  // The reader and the player take the whole window.
  const reading = /^\/([^/]+\/read|es)\/|^\/year$/.test(pathname);
  const trail = useTrail(reading);
  useConnection();
  useDiscordStatus();
  useTracking();
  useSync();
  usePublicPage();
  useCircle();
  usePresence();
  // Before those that have something to say
  useSystemNotices();
  useNews();
  useChats();
  useTogether();
  useReleases();
  useCatchingUp();
  useEntryLinks();
  useUpdates();
  useYear();
  useAddresses();
  useHelpKey();
  const isCovered = !!welcome.use();

  useEffect(() => {
    // They decide for themselves what Escape does.
    if (reading) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !document.querySelector('dialog[open]')
      ) {
        navigate(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, reading]);

  return (
    // Links that need a connection say so instead of opening.
    <div className="flex h-screen" onClickCapture={stopAtOffline}>
      {/* React 18 doesn't know `inert`, and passes it on as it is. */}
      {/* eslint-disable-next-line react/jsx-props-no-spreading */}
      <div className="contents" {...(isCovered && { inert: '' })}>
        {!reading && <SideBar />}
        <div className="relative min-w-0 flex-1">
          {!reading && <TopBar solid={scrolled} trail={trail} />}
          <main
            ref={main}
            // Screens start under the floating top bar; banners reach behind it.
            className={`h-full overflow-y-auto overflow-x-hidden ${reading ? '' : 'pt-16 [scrollbar-gutter:stable]'}`}
          >
            <NeedsConnection>
              <Routes>
                {/* App */}
                <Route path="/" element={<Library />} />
                <Route
                  path="/favorites"
                  element={<Library key="favorites" hearts />}
                />
                <Route path="/category/:categoryName" element={<Library />} />
                <Route path="/calendar" element={<Calendar />} />
                <Route path={YEAR_PATH} element={<YearPage />} />
                <Route path="/downloads" element={<Downloads />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/people" element={<People />} />
                <Route path="/people/:username" element={<Person />} />
                <Route path="/chat" element={<Chat />} />
                <Route path="/chat/-/reports" element={<Chat reports />} />
                <Route path="/chat/:username" element={<Chat />} />
                <Route path="/together/:id" element={<TogetherPage />} />
                <Route path="/search" element={<Everywhere />} />
                <Route path="/testing" element={<Testing />} />
                {/* Animerco */}
                <Route
                  path="/animerco"
                  element={<AnimeHome key="animerco" source="animerco" />}
                />
                <Route
                  path="/animerco/search"
                  element={<SearchPage source="animerco" />}
                />
                <Route path="/animerco/episodes/:t" element={<Watch />} />
                <Route path="/animerco/movies/:a" element={<Movies />} />
                <Route path="/animerco/animes/:a" element={<Animes />} />
                <Route path="/animerco/seasons/:s" element={<Seasons />} />
                {/* Below, over all of this */}
                <Route path="/es/:t" element={null} />
                <Route path="/es/movies/:t" element={null} />
                {/* AniZone */}
                <Route
                  path="/anizone"
                  element={<AnimeHome key="anizone" source="anizone" />}
                />
                <Route
                  path="/anizone/search"
                  element={<SearchPage source="anizone" />}
                />
                <Route
                  path="/anizone/seasons/:a"
                  element={<TitleOf source="anizone" kind="seasons" />}
                />
                <Route
                  path="/anizone/movies/:a"
                  element={<TitleOf source="anizone" kind="movies" />}
                />
                {/* Shahiid */}
                <Route
                  path="/shahiid"
                  element={<AnimeHome key="shahiid" source="shahiid" />}
                />
                <Route
                  path="/shahiid/search"
                  element={<SearchPage source="shahiid" />}
                />
                <Route
                  path="/shahiid/seasons/:a"
                  element={<TitleOf source="shahiid" kind="seasons" />}
                />
                <Route path="/shahiid/series/:a" element={<SeriesPage />} />
                <Route
                  path="/shahiid/movies/:a"
                  element={<TitleOf source="shahiid" kind="movies" />}
                />
                {/* Manga */}
                <Route path="/:s" element={<Home />} />
                <Route path="/:s/manga/:m/" element={<Details />} />
                <Route path="/:s/read/:m/:n" element={<Read />} />
                <Route path="/:s/search/" element={<SearchPageManga />} />
                {/* Library titles from sources that were removed */}
                <Route
                  path="*"
                  element={
                    <div className="px-8">
                      <Message title="This source is no longer available">
                        Look for the same title on another source from the
                        sidebar.
                      </Message>
                    </div>
                  }
                />
              </Routes>
            </NeedsConnection>
          </main>
          <PlayerHost />
        </div>
      </div>
      <Welcome />
      <CategoryDialogs />
      <PosterDialog />
      <MoveDialog />
      <BringIn />
      <WhatsNew />
      <OwnTitle />
      <Toast />
      <Alerts />
      <Invite />
      <Tour />
    </div>
  );
}

export default function App() {
  useEffect(() => {
    // Afterwards, as reading all those pages would make it stutter.
    leaveSplash()
      .then(whenOnline)
      // Those that moved are asked where they are now.
      .then(firstAddresses)
      .then(whenWelcomed)
      .then(warmSources)
      .catch(console.error)
      .then(resumeDownloads)
      .catch(console.error);
    return keepPictures();
  }, []);

  return (
    <Router>
      <AppRoutes />
    </Router>
  );
}
