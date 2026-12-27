import { cloudUser, synced } from './store';

/**
 * Reimi's project on Supabase, made as `supabase/README.md` says. Neither is a
 * secret: the key only says which app is asking. While they are empty there
 * are no accounts.
 */
const PROJECT = 'https://mshrzvmhsxzlzrvrrewe.supabase.co';
const KEY = 'sb_publishable__Btc7LYv_1mxgnu5vZEynA_cu-3fwYD';

export const hasCloud = !!PROJECT && !!KEY;

/** Where a picture of someone's own is, for Discord */
export const faceURL = (face: unknown) =>
  typeof face === 'string' && /^[0-9a-f]{32}$/.test(face)
    ? `${PROJECT}/rest/v1/rpc/face?of=${face}&apikey=${KEY}`
    : undefined;

const TIMEOUT = 20_000;
/** The token is changed for a new one this long before it runs out. */
const EARLY = 60_000;

export class CloudError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function ask<T>(
  path: string,
  {
    token,
    body,
    last = false,
  }: { token?: string; body?: unknown; last?: boolean } = {},
): Promise<T> {
  const request = new AbortController();
  const timer = setTimeout(() => request.abort(), TIMEOUT);
  try {
    const res = await fetch(`${PROJECT}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      signal: request.signal,
      cache: 'no-store',
      keepalive: last,
      headers: {
        apikey: KEY,
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new CloudError(res.status, text.slice(0, 300));
    return (text ? JSON.parse(text) : undefined) as T;
  } finally {
    clearTimeout(timer);
  }
}

type Session = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: {
    id: string;
    email?: string;
    created_at?: string;
    user_metadata?: { full_name?: string; avatar_url?: string };
  };
};

const keep = ({ access_token: token, user, ...session }: Session) =>
  cloudUser.set({
    token,
    refresh: session.refresh_token,
    until: Date.now() + session.expires_in * 1000,
    id: user.id,
    email: user.email ?? '',
    name: user.user_metadata?.full_name ?? user.email ?? 'You',
    picture: user.user_metadata?.avatar_url,
    since: user.created_at,
  });

let renewing: Promise<string> | undefined;

/** Each renewal can be used once, so there is only one at a time. */
function renew() {
  renewing ??= (async () => {
    const user = cloudUser.get();
    if (!user) throw new CloudError(401, 'Not logged in');
    try {
      const session = await ask<Session>(
        '/auth/v1/token?grant_type=refresh_token',
        { body: { refresh_token: user.refresh } },
      );
      // Logged out meanwhile
      if (cloudUser.get()?.id !== user.id) {
        throw new CloudError(401, 'Not logged in');
      }
      keep(session);
      return session.access_token;
    } catch (error) {
      const refused =
        error instanceof CloudError && [400, 401, 403].includes(error.status);
      if (refused && cloudUser.get()?.refresh === user.refresh) {
        cloudUser.set({ ...user, expired: true });
      }
      throw error;
    }
  })().finally(() => {
    renewing = undefined;
  });
  return renewing;
}

/** Asks as who is logged in */
/** `last` is for a request that the window needn't stay open for */
export async function askCloud<T>(
  path: string,
  body?: unknown,
  last = false,
): Promise<T> {
  const user = cloudUser.get();
  if (!user || user.expired) throw new CloudError(401, 'Not logged in');
  const token = user.until - Date.now() > EARLY ? user.token : await renew();
  try {
    return await ask<T>(path, { token, body, last });
  } catch (error) {
    // The computer's clock may be wrong.
    if (!(error instanceof CloudError) || error.status !== 401) throw error;
    return ask<T>(path, { token: await renew(), body });
  }
}

/** For those who logged in before it was kept */
export async function findSince() {
  const { id, created_at: since } =
    await askCloud<Session['user']>('/auth/v1/user');
  cloudUser.update((user) => (user?.id === id ? { ...user, since } : user));
}

/** Opens the browser. Null when it was given up. */
export async function signIn(): Promise<Session | null> {
  const answer = (await window.electron.ipcRenderer.invoke(
    'sign-in',
    PROJECT,
  )) as { code: string; verifier: string } | null;
  if (!answer) return null;
  return ask<Session>('/auth/v1/token?grant_type=pkce', {
    body: { auth_code: answer.code, code_verifier: answer.verifier },
  });
}

export const stopSignIn = () =>
  window.electron.ipcRenderer.sendMessage('stop-sign-in');

export const enter = keep;

/** What is on this computer stays, and so does what the account has. */
export function leave() {
  const user = cloudUser.get();
  cloudUser.set(null);
  if (user && !user.expired) {
    ask('/auth/v1/logout?scope=local', { token: user.token, body: {} }).catch(
      () => {},
    );
  }
}

/** Removes the account and all it has; this computer keeps its own. */
export async function deleteAccount() {
  await askCloud('/rest/v1/rpc/delete_account', {});
  cloudUser.set(null);
  synced.set(null);
}
