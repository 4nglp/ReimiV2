import { app, net, session } from 'electron';

/**
 * Many providers' DNS takes 5 to 25 seconds to find the smaller sites, which
 * is most of what opening a source took. These answer in a fraction of one.
 * By number, because finding them by name would need the slow one first.
 */
const SERVERS = ['https://1.1.1.1/dns-query', 'https://8.8.8.8/dns-query'];
const TIMEOUT = 1500;
/** Between checks, when a name can't be found */
const PAUSE = 30 * 1000;

const answers = async (server: string) => {
  // The name `example.com`, asked for as DNS asks for it
  const res = await net.fetch(
    `${server}?dns=AAABAAABAAAAAAAAB2V4YW1wbGUDY29tAAABAAE`,
    {
      headers: { accept: 'application/dns-message' },
      signal: AbortSignal.timeout(TIMEOUT),
    },
  );
  if (!res.ok) throw new Error(`${server} answered ${res.status}`);
};

let checkedAt = 0;

/**
 * Only "secure" uses them from the first request on, and it never falls back
 * by itself. Some networks block them, so there the system's DNS is used.
 */
async function check() {
  checkedAt = Date.now();
  const reached = await Promise.any(SERVERS.map(answers)).then(
    () => true,
    () => false,
  );
  app.configureHostResolver(
    reached
      ? { secureDnsMode: 'secure', secureDnsServers: SERVERS }
      : { secureDnsMode: 'off' },
  );
}

/** Call once the app is ready, before anything is asked for */
export default function startFastDNS() {
  const { webRequest } = session.defaultSession;
  // A search for a name that has begun doesn't change over, and would hang for
  // half a minute where they are blocked. So the first requests wait.
  const checked = check();
  webRequest.onBeforeRequest(
    { urls: ['https://*/*'] },
    async ({ url }, proceed) => {
      if (!SERVERS.some((server) => url.startsWith(server))) await checked;
      proceed({});
    },
  );
  checked
    .then(() => setTimeout(() => webRequest.onBeforeRequest(null)))
    .catch(() => undefined);
  // The network may have changed since.
  webRequest.onErrorOccurred(({ error }) => {
    if (
      error === 'net::ERR_NAME_NOT_RESOLVED' &&
      Date.now() - checkedAt > PAUSE
    ) {
      check();
    }
  });
}
