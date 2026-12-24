import net from 'net';
import path from 'path';

/**
 * Tells the Discord app on this computer what is open in Reimi, over the local
 * socket it listens on.
 */

/** What is sent as Discord's `activity`; null shows nothing */
export type Activity =
  | (Record<string, unknown> & { assets?: Record<string, string> })
  | null;

const HANDSHAKE = 0;
const FRAME = 1;
const CLOSE = 2;
const PING = 3;
const PONG = 4;

const SOCKETS = 10;
/** Discord may be opened later, or restarted. */
const RETRY_AFTER = 15000;
/** It takes five updates in 20 seconds and drops the rest. */
const SEND_EVERY = 4000;
/** Going to the next episode clears it and sets it again at once. */
const SETTLE = 400;

function socketPath(index: number) {
  if (process.platform === 'win32') return `\\\\?\\pipe\\discord-ipc-${index}`;
  const { XDG_RUNTIME_DIR, TMPDIR } = process.env;
  return path.join(XDG_RUNTIME_DIR || TMPDIR || '/tmp', `discord-ipc-${index}`);
}

/** The application's icon as it is now on Discord's developer page */
async function findLogo(clientId: string) {
  const response = await fetch(
    `https://discord.com/api/v10/applications/${clientId}/rpc`,
    { signal: AbortSignal.timeout(5000) },
  );
  const { icon } = (await response.json()) as { icon?: string };
  return icon
    ? `https://cdn.discordapp.com/app-icons/${clientId}/${icon}.png?size=256`
    : '';
}

/** The renderer writes "logo" where that icon goes. */
function withLogo(activity: Activity, logo: string): Activity {
  if (!activity?.assets) return activity;
  const assets = Object.entries(activity.assets)
    .map(([name, value]) => [name, value === 'logo' ? logo : value])
    .filter(([, value]) => value);
  return { ...activity, assets: Object.fromEntries(assets) };
}

function frame(op: number, data: unknown) {
  const body = Buffer.from(JSON.stringify(data));
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

export default function connectDiscord(clientId: string) {
  let wanted: Activity = null;
  let socket: net.Socket | null = null;
  let ready = false;
  let sentAt = 0;
  let logo = '';
  let sent = 'null';
  let sending: ReturnType<typeof setTimeout> | undefined;
  let retrying: ReturnType<typeof setTimeout> | undefined;

  const send = () => {
    clearTimeout(sending);
    const text = JSON.stringify(wanted);
    if (!ready || text === sent) return;
    sending = setTimeout(
      () => {
        if (!ready || !socket) return;
        sent = JSON.stringify(wanted);
        sentAt = Date.now();
        socket.write(
          frame(FRAME, {
            cmd: 'SET_ACTIVITY',
            args: { pid: process.pid, activity: withLogo(wanted, logo) },
            nonce: String(sentAt),
          }),
        );
      },
      Math.max(SETTLE, sentAt + SEND_EVERY - Date.now()),
    );
  };

  const begin = async (current: net.Socket) => {
    try {
      logo ||= await findLogo(clientId);
    } catch {
      // It shows without one, and asks again the next time.
    }
    if (socket !== current) return;
    ready = true;
    sent = 'null';
    send();
  };

  const connect = (index = 0) => {
    clearTimeout(retrying);
    retrying = undefined;
    // Only while there is something to show
    if (!wanted || socket) return;
    if (index === SOCKETS) {
      retrying = setTimeout(() => connect(), RETRY_AFTER);
      return;
    }
    const current = net.createConnection(socketPath(index));
    socket = current;
    let opened = false;
    let received = Buffer.alloc(0);

    current.on('connect', () => {
      opened = true;
      current.write(frame(HANDSHAKE, { v: 1, client_id: clientId }));
    });
    current.on('data', (chunk) => {
      received = Buffer.concat([received, chunk]);
      while (received.length >= 8) {
        const op = received.readInt32LE(0);
        const end = 8 + received.readInt32LE(4);
        if (received.length < end) return;
        const body = received.subarray(8, end).toString();
        received = received.subarray(end);
        if (op === PING) current.write(frame(PONG, JSON.parse(body)));
        else if (op === CLOSE) current.destroy();
        else if (op === FRAME && JSON.parse(body).evt === 'READY') {
          begin(current);
        }
      }
    });
    // `close` follows and does the rest.
    current.on('error', () => {});
    current.on('close', () => {
      socket = null;
      ready = false;
      if (opened) retrying = setTimeout(() => connect(), RETRY_AFTER);
      else connect(index + 1);
    });
  };

  return (activity: Activity) => {
    if (!clientId) return;
    wanted = activity;
    if (!socket && !retrying) connect();
    send();
  };
}
