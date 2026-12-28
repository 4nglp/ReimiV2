import { prefs } from './store';

/*
 * The keys of the readers and the player. They are physical ones (`e.code`),
 * so they work with any layout. Escape always leaves and can't be changed.
 */

export type KeySet = 'reader' | 'player';

type Action = {
  id: string;
  what: string;
  key: string;
  /** Does it too, whatever is chosen */
  also?: string;
  /** Also does it, but isn't worth saying */
  hidden?: string;
};

const setOf = <T extends Action>(actions: readonly T[]) => actions;

export const keySets = {
  reader: setOf([
    { id: 'left', what: 'Page on the left', key: 'KeyA', also: 'ArrowLeft' },
    { id: 'right', what: 'Page on the right', key: 'KeyD', also: 'ArrowRight' },
    { id: 'next', what: 'Next page', key: 'Space' },
    { id: 'up', what: 'Scroll up', key: 'KeyW', also: 'ArrowUp' },
    { id: 'down', what: 'Scroll down', key: 'KeyS', also: 'ArrowDown' },
    { id: 'first', what: 'First page', key: 'Home' },
    { id: 'last', what: 'Last page', key: 'End' },
    {
      id: 'zoomIn',
      what: 'Zoom in',
      key: 'Equal',
      hidden: 'NumpadAdd',
    },
    {
      id: 'zoomOut',
      what: 'Zoom out',
      key: 'Minus',
      hidden: 'NumpadSubtract',
    },
    {
      id: 'zoomReset',
      what: 'Back to 100%',
      key: 'Digit0',
      hidden: 'Numpad0',
    },
    { id: 'fullscreen', what: 'Fullscreen', key: 'KeyF' },
    { id: 'previousChapter', what: 'Previous chapter', key: 'KeyV' },
    { id: 'nextChapter', what: 'Next chapter', key: 'KeyN' },
    { id: 'list', what: 'Chapter list', key: 'KeyC' },
    { id: 'series', what: 'Back to the manga or novel', key: 'KeyB' },
  ] as const),
  player: setOf([
    { id: 'play', what: 'Play or pause', key: 'Space' },
    { id: 'back', what: 'Back 5 s', key: 'KeyA', also: 'ArrowLeft' },
    { id: 'forward', what: 'Forward 5 s', key: 'KeyD', also: 'ArrowRight' },
    { id: 'louder', what: 'Volume up', key: 'KeyW', also: 'ArrowUp' },
    { id: 'quieter', what: 'Volume down', key: 'KeyS', also: 'ArrowDown' },
    { id: 'mute', what: 'Mute', key: 'KeyM' },
    { id: 'subtitles', what: 'Subtitles on or off', key: 'KeyC' },
    { id: 'fullscreen', what: 'Fullscreen', key: 'KeyF' },
    { id: 'skip', what: 'Skip intro or play next', key: 'Enter' },
    { id: 'previousEpisode', what: 'Previous episode', key: 'KeyV' },
    { id: 'nextEpisode', what: 'Next episode', key: 'KeyN' },
    { id: 'list', what: 'Episode list', key: 'KeyE' },
    { id: 'series', what: 'Back to the anime', key: 'KeyB' },
    // Last, so that whoever gave this key to something else keeps it.
    { id: 'mini', what: 'Mini player and back', key: 'KeyI' },
  ] as const),
};

export type ActionId<S extends KeySet> = (typeof keySets)[S][number]['id'];

/** What was chosen, as `<set>.<action>`; the others have their own key */
export type ChosenKeys = Record<string, string>;

const actionsOf = (set: KeySet): readonly Action[] => keySets[set];

export const keyOfAction = (set: KeySet, id: string, chosen: ChosenKeys) =>
  chosen[`${set}.${id}`] ?? actionsOf(set).find((one) => one.id === id)!.key;

/** Keys the app, the system or the page needs itself */
const RESERVED =
  /^(Escape|Tab|(Alt|Control|Shift|Meta|OS)(Left|Right)?|(Caps|Num|Scroll)Lock|ContextMenu|PrintScreen|Page(Up|Down)|Unidentified|)$/;

export const canChoose = (set: KeySet, code: string) =>
  !RESERVED.test(code) &&
  !actionsOf(set).some(({ also, hidden }) => also === code || hidden === code);

/** Which other action has the key already */
export const takenBy = (
  set: KeySet,
  id: string,
  code: string,
  chosen: ChosenKeys,
) =>
  actionsOf(set).find(
    (one) => one.id !== id && keyOfAction(set, one.id, chosen) === code,
  );

/** Gives an action a key. One that had it takes the key this one leaves. */
export function choose(
  set: KeySet,
  id: string,
  code: string,
  chosen: ChosenKeys,
): ChosenKeys {
  if (!canChoose(set, code)) return chosen;
  const next = { ...chosen };
  const give = (to: string, key: string) => {
    if (actionsOf(set).find((one) => one.id === to)!.key === key) {
      delete next[`${set}.${to}`];
    } else next[`${set}.${to}`] = key;
  };
  const other = takenBy(set, id, code, chosen);
  if (other) give(other.id, keyOfAction(set, id, chosen));
  give(id, code);
  return next;
}

export const isChanged = (set: KeySet, chosen: ChosenKeys) =>
  Object.keys(chosen).some((name) => name.startsWith(`${set}.`));

export const withoutChanges = (set: KeySet, chosen: ChosenKeys) =>
  Object.fromEntries(
    Object.entries(chosen).filter(([name]) => !name.startsWith(`${set}.`)),
  );

/** What a press is for. With Ctrl only the usual keys zoom, as anywhere. */
export function actionAt<S extends KeySet>(
  set: S,
  { code, ctrlKey }: Pick<KeyboardEvent, 'code' | 'ctrlKey'>,
  chosen: ChosenKeys = prefs.get().keys,
): ActionId<S> | undefined {
  const all = actionsOf(set);
  const found = ctrlKey
    ? all.find(
        ({ id, key, hidden }) =>
          id.startsWith('zoom') && (key === code || hidden === code),
      )
    : all.find(
        ({ id, also, hidden }) =>
          also === code ||
          hidden === code ||
          keyOfAction(set, id, chosen) === code,
      );
  return found?.id as ActionId<S> | undefined;
}

const NAMES: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Equal: '+',
  Minus: '−',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  IntlBackslash: '<',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  BracketLeft: '[',
  BracketRight: ']',
  Delete: 'Del',
  Insert: 'Ins',
  NumpadAdd: 'Num +',
  NumpadSubtract: 'Num −',
  NumpadMultiply: 'Num *',
  NumpadDivide: 'Num /',
  NumpadDecimal: 'Num .',
  NumpadEnter: 'Num Enter',
};

/** "KeyA" -> "A" */
export const keyName = (code: string) =>
  NAMES[code] ??
  code.replace(/^Key(?=.$)|^Digit(?=\d$)/, '').replace(/^Numpad/, 'Num ');

/** What the keys are called now, to say them on a screen */
export function useKeyNames<S extends KeySet>(set: S) {
  const { keys } = prefs.use();
  return (id: ActionId<S>) => keyName(keyOfAction(set, id, keys));
}
