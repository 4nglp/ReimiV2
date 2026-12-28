import { ReactNode, useState } from 'react';
import {
  FriendsDemo,
  KeysDemo,
  LibraryDemo,
  MenuDemo,
  SearchDemo,
} from './demos';
import { LoginForm } from '../settings/AniList';
import Setting from '../settings/Setting';
import change from '../settings/change';
import useLogIn from '../settings/useLogIn';
import Dialog from '../ui/Dialog';
import Segmented from '../ui/Segmented';
import Switch from '../ui/Switch';
import { hasCloud, stopSignIn } from '../../lib/cloud';
import { online } from '../../lib/online';
import { account, cloudUser, prefs } from '../../lib/store';
import { Language, sourcesOf } from '../../lib/welcome';
import { SourceKind, sourceGroups } from '../../sources/shown';

export type Choice = { kinds: SourceKind[]; language: Language };

/** What to browse, which decides on the sources in the sidebar */
export function Choose({
  choice: { kinds, language },
  onChange,
}: {
  choice: Choice;
  onChange: (choice: Choice) => void;
}) {
  return (
    <div>
      <h3 className="mb-3 font-medium">What are you here for?</h3>
      <div
        role="group"
        aria-label="Kinds"
        className="grid gap-3 sm:grid-cols-3"
      >
        {sourceGroups.map(({ kind }) => {
          const isChosen = kinds.includes(kind);
          const { sources, others } = sourcesOf(kind, language);
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={isChosen}
              onClick={() =>
                onChange({
                  language,
                  kinds: isChosen
                    ? kinds.filter((one) => one !== kind)
                    : [...kinds, kind],
                })
              }
              className={`flex min-h-36 flex-col justify-between rounded-2xl border p-5 text-start transition-[transform,background-color,color,border-color] duration-150 ease-out active:scale-[0.98] ${isChosen ? 'border-ink bg-ink text-paper' : 'border-line bg-surface text-ink hover:border-control'}`}
            >
              <span className="font-heading text-3xl font-semibold">
                {kind}
              </span>
              <span
                className={`text-sm leading-6 ${isChosen ? 'text-paper/70' : 'text-muted'}`}
              >
                {others && 'Only in Arabic. '}
                {sources.map(({ name }) => name).join(', ')}
              </span>
            </button>
          );
        })}
      </div>
      <h3 className="mb-3 mt-8 font-medium">In which language?</h3>
      <Segmented<Language>
        label="Language"
        value={language}
        onChange={(next) => onChange({ kinds, language: next })}
        options={[
          { value: 'AR', label: 'Arabic' },
          { value: 'EN', label: 'English' },
          { value: 'both', label: 'Both' },
        ]}
      />
    </div>
  );
}

/** The accounts, all of which can wait */
export function Connect() {
  const user = cloudUser.use();
  const anilist = account.use();
  const { discord } = prefs.use();
  const isOnline = online.use();
  const { waiting, start } = useLogIn();
  const [open, setOpen] = useState(false);
  return (
    <div className="divide-y divide-line rounded-xl border border-line">
      {hasCloud && (
        <Setting
          title="Reimi account"
          hint={
            waiting
              ? 'Go on in your browser.'
              : 'Keeps your library and progress the same on every computer, and lets you add friends.'
          }
        >
          {user && (
            <span className="text-muted">
              Logged in as <bdi>{user.name}</bdi>
            </span>
          )}
          {!user && waiting && (
            <button
              type="button"
              className="btn btn-quiet"
              onClick={stopSignIn}
            >
              Cancel
            </button>
          )}
          {!user && !waiting && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!isOnline}
              onClick={start}
            >
              Log in with Google
            </button>
          )}
        </Setting>
      )}
      <Setting
        title="AniList"
        hint="What you finish here is added to your list there, and the other way around."
      >
        {anilist ? (
          <span className="text-muted">
            Logged in as <bdi>{anilist.name}</bdi>
          </span>
        ) : (
          <button
            type="button"
            className="btn btn-quiet"
            disabled={!isOnline}
            onClick={() => setOpen(true)}
          >
            Log in
          </button>
        )}
      </Setting>
      <Setting
        title="Discord"
        hint="Shows what you watch and read on your Discord profile."
      >
        <Switch
          label="Show on Discord"
          on={discord}
          onChange={(on) => change({ discord: on })}
        />
      </Setting>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Log in to AniList"
      >
        {open && <LoginForm onDone={() => setOpen(false)} />}
      </Dialog>
    </div>
  );
}

export type GuidePage = {
  id: string;
  title: string;
  text: ReactNode[];
  demo: ReactNode;
};

export const guide: GuidePage[] = [
  {
    id: 'search',
    title: 'Find anything',
    text: [
      'Press / on any page to search. It looks where you are: in your library, or on the source that is open.',
      'Type / once more to look somewhere else. Choose a source, one of your categories, or everywhere at once.',
    ],
    demo: <SearchDemo />,
  },
  {
    id: 'library',
    title: 'Keep what you like',
    text: [
      'Add to library, on the page of a title, keeps it here with your place in it. Drag its cover onto a category in the sidebar to sort it.',
      'The bell tells you when something in your library gets a new chapter or episode. The calendar says when the next ones air.',
    ],
    demo: <LibraryDemo />,
  },
  {
    id: 'menu',
    title: 'Right click for more',
    text: [
      'On a cover it shows what the title is about and where to go on, and in your library what you can do with it.',
      'On a chapter or an episode it marks what you have finished already. Chapters can be downloaded there too, and then open without a connection.',
    ],
    demo: <MenuDemo />,
  },
  {
    id: 'keys',
    title: 'Watch and read',
    text: [
      'Move the pointer to the top or the bottom edge for the controls, and right click for the settings.',
      'You need neither with these keys. All of them can be changed in Settings.',
      'Mini keeps an episode playing in a corner while you look around. Drag it to another one, or click it to go back.',
    ],
    demo: <KeysDemo />,
  },
  ...(hasCloud
    ? [
        {
          id: 'friends',
          title: 'Bring your friends',
          text: [
            'Log in and make your profile public, and friends can find you under People. Two who follow each other are friends.',
            'You then see what they are watching, can recommend titles to each other, and chat. Your profile stays private until you turn it on.',
          ],
          demo: <FriendsDemo />,
        },
      ]
    : []),
];
