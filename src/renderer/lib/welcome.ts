import createSignal from './signal';
import {
  cloudUser,
  defaultPrefs,
  favorites,
  greeted,
  library,
  prefs,
  progress,
  watching,
} from './store';
import { same } from './syncRules';
import { SourceKind, sourceGroups } from '../sources/shown';

/* What is asked when Reimi is opened for the first time */

export type Language = 'AR' | 'EN' | 'both';

/** The sources of a kind in that language, or all when there are none */
export function sourcesOf(kind: SourceKind, language: Language) {
  const all = sourceGroups.find((group) => group.kind === kind)!.sources;
  const fitting = all.filter(
    (source) =>
      language === 'both' || ['Multi', language].includes(source.language),
  );
  return {
    sources: fitting.length ? fitting : all,
    /** They are in another language, which has to be said */
    others: !fitting.length,
  };
}

/** Turns off the sources that weren't asked for; Settings has them all. */
export function choose(kinds: SourceKind[], language: Language) {
  const wanted = new Set(
    kinds.flatMap((kind) =>
      sourcesOf(kind, language).sources.map(({ id }) => id),
    ),
  );
  prefs.update((now) => ({
    ...now,
    sourcesOff: sourceGroups
      .flatMap(({ sources }) => sources.map(({ id }) => id))
      .filter((id) => !wanted.has(id)),
    ...(language === 'both'
      ? {}
      : { subtitles: { language: language.toLowerCase(), name: '' } }),
  }));
}

/** Nothing was done here yet, so nobody who updates is welcomed. */
export const isNew = () =>
  !cloudUser.get() &&
  !library.get().length &&
  !favorites.get().length &&
  !Object.keys(progress.get()).length &&
  !Object.keys(watching.get()).length &&
  same(prefs.get(), defaultPrefs);

/** Closed halfway through, it is there again the next time. */
function begin() {
  if (!greeted.get()) greeted.set(isNew() ? 'started' : 'done');
  return greeted.get() === 'started' ? 'welcome' : null;
}

/** The whole of it, or only the guide, from Settings */
export const welcome = createSignal<'welcome' | 'guide' | null>(begin());

export function endWelcome() {
  greeted.set('done');
  welcome.set(null);
}

/** The sources aren't loaded before it is known which ones are wanted. */
export const whenWelcomed = () =>
  new Promise<void>((resolve) => {
    if (welcome.get() !== 'welcome') {
      resolve();
      return;
    }
    const stop = welcome.subscribe(() => {
      if (welcome.get() === 'welcome') return;
      stop();
      resolve();
    });
  });
