import { askAniList } from './anilist';
import { account, catchingUp, caught, given, sent, waiting } from './store';

/** Reimi's number on AniList; not a secret */
const CLIENT = 61417;

/** AniList's own page, which ends with a code to paste here */
export const LOGIN_PAGE = `https://anilist.co/api/v2/oauth/authorize?client_id=${CLIENT}&response_type=token`;

/** The code, also out of the whole address it came in */
const codeIn = (text: string) =>
  (text.match(/access_token=([^&\s]+)/)?.[1] ?? text).replace(/\s+/g, '');

export async function logIn(text: string) {
  const token = codeIn(text);
  const { Viewer } = await askAniList<{
    Viewer: { id: number; name: string; avatar: { large: string } };
  }>('{ Viewer { id name avatar { large } } }', {}, token);
  const before = account.get();
  if (before && before.id !== Viewer.id) {
    waiting.set({});
    sent.set([]);
    given.set([]);
    caught.set({});
    catchingUp.set([]);
  }
  account.set({
    token,
    id: Viewer.id,
    name: Viewer.name,
    avatar: Viewer.avatar.large,
  });
  return Viewer.name;
}

export function logOut() {
  account.set(null);
  waiting.set({});
  sent.set([]);
  given.set([]);
  caught.set({});
  catchingUp.set([]);
}
