import { ReactNode } from 'react';
import { ActionId, KeySet, useKeyNames } from '../../lib/keys';

/* Small pictures of the app for the guide. The text beside them says it all,
   so they are hidden from screen readers. */

function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="flex min-h-[340px] select-none flex-col justify-center rounded-2xl border border-line bg-surface p-6 lg:p-8"
    >
      {children}
    </div>
  );
}

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-md border border-b-2 border-ink/20 bg-line px-1.5 font-sans text-[13px] font-medium">
      {children}
    </kbd>
  );
}

/** A cover without a title of its own */
function Blank({ className = '' }: { className?: string }) {
  return (
    <span
      className={`block aspect-[2/3] rounded-md border border-ink/10 bg-line ${className}`}
    />
  );
}

export function SearchDemo() {
  const places = [
    ['3asq', 'Manga'],
    ['Everywhere', 'Every source'],
    ['Reading', 'Category'],
  ];
  return (
    <Frame>
      <div className="flex h-11 rounded-lg border border-ink text-[15px]">
        <span className="flex items-center rounded-s-lg bg-line px-4 text-sm font-medium">
          Library
        </span>
        <span className="flex flex-1 items-center border-s border-ink px-4">
          /3a
          <span className="ms-0.5 h-5 w-px bg-ink" />
        </span>
      </div>
      <div className="mt-2 rounded-[14px] border border-ink/10 bg-paper p-1.5">
        {places.map(([name, note], i) => (
          <div
            key={name}
            className={`flex h-10 items-center justify-between rounded-lg px-3 text-[15px] ${i ? 'text-muted' : 'bg-ink/10 font-medium'}`}
          >
            {name}
            <span className="text-sm text-muted">{note}</span>
          </div>
        ))}
      </div>
      <div className="mt-6 text-sm leading-6 text-muted">
        <span className="font-medium text-ink">/3asq solo</span> looks for
        “solo” on 3asq
      </div>
    </Frame>
  );
}

export function LibraryDemo() {
  return (
    <Frame>
      <div className="flex gap-6">
        <div className="w-40 shrink-0 text-[15px]">
          <div className="px-3 pb-2 font-medium">Categories</div>
          <div className="px-3 py-2 text-muted">Reading</div>
          <div className="relative rounded-lg bg-ink px-3 py-2 font-medium text-paper">
            To watch
            <Blank className="absolute -bottom-12 -end-8 w-14 rotate-6 !border-ink/40 shadow-[0_12px_30px_rgb(0_0_0/0.7)]" />
          </div>
          <div className="px-3 py-2 text-muted">Finished</div>
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-3 self-center">
          <Blank />
          <Blank className="opacity-30" />
          <Blank />
        </div>
      </div>
      <div className="mt-10 flex items-center gap-3 rounded-[14px] border border-ink/10 bg-paper p-3">
        <Blank className="w-9 shrink-0" />
        <span className="text-sm leading-5">
          <span className="block font-medium">Episode 8 is out</span>
          <span className="text-muted">In your library</span>
        </span>
      </div>
    </Frame>
  );
}

export function MenuDemo() {
  return (
    <Frame>
      {['Chapter 14', 'Chapter 13', 'Chapter 12', 'Chapter 11'].map(
        (name, i) => (
          <div
            key={name}
            className={`relative flex h-12 items-center justify-between rounded-lg px-4 text-[15px] ${i === 1 ? 'bg-ink/10' : ''} ${i > 1 ? 'text-muted' : ''}`}
          >
            {name}
            {i > 1 && <span className="text-sm">Read</span>}
            {i === 1 && (
              <span className="absolute end-4 top-8 z-10 block w-56 rounded-[14px] border border-ink/15 bg-paper p-1.5 text-sm shadow-[0_20px_50px_rgb(0_0_0/0.6)]">
                <span className="flex h-8 items-center px-3 text-muted">
                  Mark as read
                </span>
                <span className="flex h-10 items-center rounded-lg bg-ink/10 px-3">
                  Only this chapter
                </span>
                <span className="flex h-10 items-center px-3">Up to 13</span>
                <span className="flex h-10 items-center px-3">Download</span>
              </span>
            )}
          </div>
        ),
      )}
      <div className="h-14" />
    </Frame>
  );
}

function Keys<S extends KeySet>({
  set,
  title,
  shown,
}: {
  set: S;
  title: string;
  shown: [ActionId<S>, string][];
}) {
  const nameOf = useKeyNames(set);
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-3 font-medium">{title}</div>
      {shown.map(([id, what]) => (
        <div
          key={id}
          className="flex h-11 items-center justify-between gap-3 border-t border-line text-sm"
        >
          <span className="truncate text-muted">{what}</span>
          <Key>{nameOf(id)}</Key>
        </div>
      ))}
    </div>
  );
}

/** As they are now: they can be changed. */
export function KeysDemo() {
  return (
    <Frame>
      <div className="flex gap-8">
        <Keys
          set="player"
          title="Player"
          shown={[
            ['play', 'Play, pause'],
            ['skip', 'Skip the intro'],
            ['subtitles', 'Subtitles'],
            ['fullscreen', 'Fullscreen'],
            ['series', 'Back to anime'],
          ]}
        />
        <Keys
          set="reader"
          title="Reader"
          shown={[
            ['next', 'Next page'],
            ['nextChapter', 'Next chapter'],
            ['list', 'Chapter list'],
            ['fullscreen', 'Fullscreen'],
            ['series', 'Back to title'],
          ]}
        />
      </div>
    </Frame>
  );
}

export function FriendsDemo() {
  const friends = [
    ['A', 'Aya', 'Watching episode 5'],
    ['S', 'Sami', 'Reading chapter 112'],
    ['N', 'Nour', 'Online'],
  ];
  return (
    <Frame>
      {friends.map(([letter, name, what]) => (
        <div key={name} className="flex h-16 items-center gap-4">
          <span className="relative flex h-11 w-11 items-center justify-center rounded-lg bg-line font-medium">
            {letter}
            <span className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-surface bg-ink" />
          </span>
          <span className="text-[15px] leading-6">
            <span className="block font-medium">{name}</span>
            <span className="block text-sm text-muted">{what}</span>
          </span>
        </div>
      ))}
      <div className="mt-4 w-fit max-w-full rounded-[14px] rounded-es-sm bg-line px-4 py-2.5 text-[15px]">
        you have to watch this one
      </div>
    </Frame>
  );
}
