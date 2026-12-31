import Account from '../components/settings/Account';
import AniList from '../components/settings/AniList';
import Backup from '../components/settings/Backup';
import Browsing from '../components/settings/Browsing';
import Changelog from '../components/settings/Changelog';
import Discord from '../components/settings/Discord';
import Footer from '../components/settings/Footer';
import Guide from '../components/settings/Guide';
import Notifications from '../components/settings/Notifications';
import Novels from '../components/settings/Novels';
import Player from '../components/settings/Player';
import Reader from '../components/settings/Reader';
import Sections from '../components/settings/Sections';
import { hasCloud } from '../lib/cloud';
import { update } from '../lib/updates';

/** What is changed most comes first; each `id` is that of its `Section`. */
export default function Settings() {
  const isReady = update.use().status === 'ready';
  const links = [
    ...(hasCloud ? [{ id: 'account', name: 'Account' }] : []),
    { id: 'player', name: 'Player' },
    { id: 'reader', name: 'Reader' },
    { id: 'novels', name: 'Novels' },
    { id: 'sources', name: 'Sources' },
    { id: 'notifications', name: 'Notifications' },
    { id: 'anilist', name: 'AniList' },
    { id: 'discord', name: 'Discord' },
    { id: 'backup', name: 'Backup' },
    { id: 'guide', name: 'Guide' },
    { id: 'about', name: 'About', note: isReady ? 'Update' : undefined },
  ];

  return (
    <div className="max-w-6xl px-8 pb-16 pt-6">
      <h1 className="font-heading text-3xl font-semibold">Settings</h1>
      <div className="mt-8 lg:grid lg:grid-cols-[160px_minmax(0,1fr)] lg:gap-x-12">
        <Sections links={links} />
        <div>
          <Account />
          <Player />
          <Reader />
          <Novels />
          <Browsing />
          <Notifications />
          <AniList />
          <Discord />
          <Backup />
          <Guide />
          <Changelog />
          <Footer />
        </div>
      </div>
    </div>
  );
}
