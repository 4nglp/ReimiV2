import {
  ChangeEvent,
  FormEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import Avatar from './Avatar';
import Cover from '../ui/Cover';
import Dialog from '../ui/Dialog';
import { say, sayUndo } from '../ui/Toast';
import { useArt } from '../../lib/art';
import { findCharacters } from '../../lib/characters';
import { useGoing } from '../../lib/continue';
import { useLoad } from '../../lib/load';
import {
  MAX_BIO,
  MAX_NAME,
  largePicture,
  shrink,
  shrinkMoving,
  useMe,
  useOwnBanner,
} from '../../lib/me';
import { linkOf } from '../../lib/posters';
import { Me, account, cloudUser, library, me } from '../../lib/store';
import { safeDecode } from '../../lib/text';

/** How many titles are looked at for artwork; AniList answers 30 a minute. */
const STEP = 12;

type Part = 'picture' | 'banner';

const sizes = {
  picture: { width: 384, height: 384 },
  banner: { width: 1920, height: 480 },
};

function Option({
  src,
  label,
  title,
  on,
  shape,
  onPick,
}: {
  /** Without one it is `title` in words */
  src?: string;
  label: string;
  title: string;
  on: boolean;
  shape: string;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={on}
        title={title}
        onClick={onPick}
        className="group block w-full text-start"
      >
        <span className="relative block">
          {src ? (
            <Cover
              src={src}
              title={title}
              className={`w-full !rounded-lg [&_img]:object-top ${shape}`}
            />
          ) : (
            <span
              className={`flex items-center justify-center rounded-lg bg-ink/[0.07] px-3 text-center text-sm text-muted ${shape}`}
            >
              {title}
            </span>
          )}
          <span
            aria-hidden
            className={`absolute inset-0 rounded-lg ring-ink transition-shadow duration-150 ${on ? 'ring-2' : 'group-hover:ring-1'}`}
          />
        </span>
        <bdi
          className={`mt-1.5 block truncate text-xs transition-colors duration-150 ${on ? 'font-medium' : 'text-muted'}`}
        >
          {label}
        </bdi>
      </button>
    </li>
  );
}

const loading = (shape: string) =>
  [1, 2, 3].map((i) => (
    <li key={i} aria-hidden className={`skeleton ${shape}`} />
  ));

/** Characters from AniList, and the pictures of the accounts */
function Pictures({
  typed,
  picked,
  onPick,
}: {
  typed: string;
  picked?: string;
  onPick: (url?: string) => void;
}) {
  const google = largePicture(cloudUser.use()?.picture);
  const aniList = account.use()?.avatar;
  const { data, error, retry } = useLoad(`characters:${typed}`, () =>
    findCharacters(typed),
  );
  const shape = 'aspect-square';
  return (
    <>
      {!typed && (
        <Option
          src={google || aniList}
          title={google || aniList ? 'From your account' : 'Your first letter'}
          label="Automatic"
          on={!picked}
          shape={shape}
          onPick={() => onPick(undefined)}
        />
      )}
      {!typed && google && aniList && (
        <Option
          src={aniList}
          title="Your picture on AniList"
          label="AniList"
          on={picked === aniList}
          shape={shape}
          onPick={() => onPick(aniList)}
        />
      )}
      {data?.map(({ url, name, from }) => (
        <Option
          key={url}
          src={url}
          title={from ? `${name}, ${from}` : name}
          label={name}
          on={picked === url}
          shape={shape}
          onPick={() => onPick(url)}
        />
      ))}
      {!data && !error && loading(shape)}
      {(error || data?.length === 0) && (
        <li className="col-span-3 self-center px-2 text-sm text-muted">
          {error
            ? "Characters couldn't be loaded."
            : 'No character has this name.'}
          {error && (
            <button
              type="button"
              onClick={retry}
              className="btn btn-quiet mt-3 block"
            >
              Try again
            </button>
          )}
        </li>
      )}
    </>
  );
}

/** Artwork of the titles in the library, those opened last first */
function Banners({
  typed,
  picked,
  onPick,
}: {
  typed: string;
  picked?: string;
  onPick: (url?: string) => void;
}) {
  const [limit, setLimit] = useState(STEP);
  const opened = new Map(
    useGoing().map(({ about, updatedAt }) => [safeDecode(about), updatedAt]),
  );
  const at = (path: string) => opened.get(safeDecode(path)) ?? 0;
  const items = library
    .use()
    .filter(({ title }) => title.toLowerCase().includes(typed.toLowerCase()))
    .sort((a, b) => at(b.path) - at(a.path));
  const asked = items.slice(0, limit);
  const { pictures, settled } = useArt(asked);
  const seen = new Set<string>();
  const options = asked.flatMap(({ path, title }) =>
    (pictures[path]?.pictures ?? []).flatMap((url) => {
      if (seen.has(url)) return [];
      seen.add(url);
      return { url, title };
    }),
  );
  const shape = 'aspect-[2/1]';
  return (
    <>
      {!typed && (
        <Option
          title="From the title you opened last"
          label="Automatic"
          on={!picked}
          shape={shape}
          onPick={() => onPick(undefined)}
        />
      )}
      {options.map(({ url, title }) => (
        <Option
          key={url}
          src={url}
          title={title}
          label={title}
          on={picked === url}
          shape={shape}
          onPick={() => onPick(url)}
        />
      ))}
      {!settled && loading(shape)}
      {settled && !options.length && (
        <li className="col-span-2 self-center px-2 text-sm text-muted">
          {typed
            ? 'No title in your library has artwork by this name.'
            : 'Artwork of the titles in your library shows here.'}
        </li>
      )}
      {settled && items.length > limit && (
        <li className="col-span-full">
          <button
            type="button"
            onClick={() => setLimit(limit + STEP)}
            className="btn w-full bg-ink/10 hover:bg-ink/20"
          >
            Show more
          </button>
        </li>
      )}
    </>
  );
}

/** Finds a picture: from the lists above, by a link, or on the computer */
function Picker({
  part,
  picked,
  onPick,
}: {
  part: Part;
  picked?: string;
  onPick: (url?: string) => void;
}) {
  const [text, setText] = useState('');
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');
  const [added, setAdded] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const choose = useRef(onPick);
  choose.current = onPick;

  const add = (url: string) => {
    setAdded((all) => [url, ...all.filter((other) => other !== url)]);
    setProblem('');
    choose.current(url);
  };

  // A link is tried as a picture, anything else is searched for.
  useEffect(() => {
    setProblem('');
    const link = linkOf(text);
    let active = true;
    const timer = setTimeout(
      () => {
        if (!link) {
          setTyped(text.trim());
          return;
        }
        const image = new Image();
        image.referrerPolicy = 'no-referrer';
        image.onload = () => active && add(link);
        image.onerror = () =>
          active && setProblem('There is no picture at this link.');
        image.src = link;
      },
      link ? 0 : 400,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [text]);

  const addFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    // So that the same one can be chosen again
    e.target.value = '';
    if (!chosen) return;
    setBusy(true);
    setProblem('');
    try {
      const { width, height } = sizes[part];
      add(
        (await shrinkMoving(chosen, part)) ??
          (await shrink(chosen, width, height)),
      );
    } catch (error) {
      console.error(error);
      setProblem("This file can't be used as a picture.");
    } finally {
      setBusy(false);
    }
  };

  const List = part === 'picture' ? Pictures : Banners;
  const placeholder =
    part === 'picture'
      ? 'Search a character, or paste a link'
      : 'Search your library, or paste a link';
  return (
    <>
      <div className="flex gap-3">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={placeholder}
          placeholder={placeholder}
          spellCheck={false}
          className="field h-11 min-w-0 flex-1 px-4"
        />
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={addFile}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => file.current?.click()}
          className="btn shrink-0 bg-ink/10 hover:bg-ink/20"
        >
          Choose a file
        </button>
      </div>
      <p role="status" className="min-h-6 pt-1.5 text-[13px] text-muted">
        {busy ? 'Getting it ready…' : problem || 'GIFs work too.'}
      </p>
      <ul
        className={`-mx-2 grid h-[min(260px,30vh)] content-start gap-3 overflow-y-auto overscroll-contain px-2 py-1 [scrollbar-gutter:stable] ${part === 'picture' ? 'grid-cols-6' : 'grid-cols-3'}`}
      >
        {added.map((url) => (
          <Option
            key={url}
            src={url}
            title="The one you added"
            label="Yours"
            on={picked === url}
            shape={part === 'picture' ? 'aspect-square' : 'aspect-[2/1]'}
            onPick={() => onPick(url)}
          />
        ))}
        <List typed={typed} picked={picked} onPick={onPick} />
      </ul>
    </>
  );
}

function Field({
  label,
  left,
  children,
}: {
  label: string;
  /** How many letters still fit, once that matters */
  left: number;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-sm">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        {left <= 20 && (
          <span className="tabular-nums text-muted">{left} left</span>
        )}
      </div>
      {children(id)}
    </div>
  );
}

function Form({ onDone }: { onDone: () => void }) {
  const shown = useMe();
  const ownBanner = useOwnBanner();
  const [before] = useState(() => me.get());
  const [name, setName] = useState(shown.name ?? '');
  const [bio, setBio] = useState(shown.bio);
  const [picture, setPicture] = useState(before.picture);
  const [banner, setBanner] = useState(before.banner);
  const [part, setPart] = useState<Part | null>(null);

  const automatic =
    largePicture(shown.user?.picture) || account.get()?.avatar || '';
  const preview = banner ?? (before.banner ? undefined : ownBanner);

  const save = (e: FormEvent) => {
    e.preventDefault();
    const wanted = name.trim();
    // The account's own name goes on following the account.
    const unchanged = !before.name && wanted === shown.name;
    const next: Me = {
      ...(wanted && !unchanged && { name: wanted }),
      ...(bio.trim() && { bio: bio.trim() }),
      ...(picture && { picture }),
      ...(banner && { banner }),
    };
    try {
      me.set(next);
      sayUndo('Profile saved', () => me.set(before));
      onDone();
    } catch (error) {
      console.error(error);
      say("Your profile couldn't be saved");
    }
  };

  const chooser = (which: Part, label: string, className: string) => (
    <button
      type="button"
      aria-expanded={part === which}
      onClick={() => setPart(part === which ? null : which)}
      className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 ${part === which ? 'bg-ink text-paper' : 'bg-black/75 hover:bg-ink hover:text-paper'} ${className}`}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={save}>
      <div className="relative h-[168px] overflow-hidden rounded-xl bg-black">
        {preview && (
          <Cover
            key={preview}
            src={preview}
            title=""
            eager
            className="!absolute inset-0 !rounded-none"
          />
        )}
        <span
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent"
        />
        <div className="absolute inset-x-4 bottom-4 flex items-end gap-4">
          <Avatar
            src={picture ?? automatic}
            name={name}
            className="h-24 w-24 !rounded-lg !bg-line [&_bdi]:text-4xl"
          />
          <bdi className="min-w-0 truncate pb-1 text-2xl font-bold leading-tight tracking-[-0.02em]">
            {name.trim() || 'Your name'}
          </bdi>
        </div>
        <div className="absolute end-3 top-3 flex gap-2">
          {chooser('picture', 'Change picture', '')}
          {chooser('banner', 'Change banner', '')}
        </div>
      </div>

      <div className="mt-5">
        {part ? (
          <Picker
            key={part}
            part={part}
            picked={part === 'picture' ? picture : banner}
            onPick={part === 'picture' ? setPicture : setBanner}
          />
        ) : (
          <div className="grid gap-5">
            <Field label="Name" left={MAX_NAME - name.length}>
              {(id) => (
                <input
                  id={id}
                  type="text"
                  dir="auto"
                  value={name}
                  maxLength={MAX_NAME}
                  onChange={(e) => setName(e.target.value)}
                  spellCheck={false}
                  className="field w-full"
                />
              )}
            </Field>
            <Field label="About you" left={MAX_BIO - bio.length}>
              {(id) => (
                <textarea
                  id={id}
                  dir="auto"
                  value={bio}
                  maxLength={MAX_BIO}
                  rows={4}
                  onChange={(e) => setBio(e.target.value)}
                  className="field !h-auto w-full resize-none py-3 leading-6"
                />
              )}
            </Field>
          </div>
        )}
      </div>

      <div className="mt-5 flex justify-end gap-3">
        {part && (
          <button
            type="button"
            onClick={() => setPart(null)}
            className="btn me-auto bg-ink/10 hover:bg-ink/20"
          >
            Name and about
          </button>
        )}
        <button
          type="button"
          onClick={onDone}
          className="btn bg-ink/10 hover:bg-ink/20"
        >
          Cancel
        </button>
        <button type="submit" className="btn btn-primary min-w-40">
          Save
        </button>
      </div>
    </form>
  );
}

/** Name, words, picture and banner of the profile */
export default function EditProfile({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  // Each opening starts afresh, and it stays while it fades out.
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (open) setCount((n) => n + 1);
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title="Edit profile" wide>
      {count > 0 && <Form key={count} onDone={onClose} />}
    </Dialog>
  );
}
