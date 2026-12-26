import { BrowserWindow, IpcMainInvokeEvent, ipcMain, shell } from 'electron';
import { createHash, randomBytes } from 'crypto';
import { createServer, Server } from 'http';

/** Has to be among the redirect URLs in the Supabase project */
const PORT = 47823;
const ADDRESS = `http://127.0.0.1:${PORT}/`;
const TIMEOUT = 5 * 60 * 1000;

const page = (title: string, text: string) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Reimi</title>
<style>
  body { margin: 0; height: 100vh; display: grid; place-content: center;
    text-align: center; background: #000; color: #fff;
    font: 16px/1.6 system-ui, sans-serif; }
  h1 { margin: 0 0 4px; font-size: 28px; }
  p { margin: 0; color: #a3a3a3; }
</style>
<h1>${title}</h1>
<p>${text}</p>
</html>`;

/**
 * Logging in happens in the browser, as Google refuses to inside of apps. It
 * ends at an address on this computer, with a code that is worth nothing
 * without the `verifier`, which never leaves the app.
 */
export default function letSignIn() {
  let stop = () => {};
  let last: Promise<unknown> = Promise.resolve();

  const signIn = async (event: IpcMainInvokeEvent, project: unknown) => {
    const start = new URL('/auth/v1/authorize', String(project));
    if (
      start.protocol !== 'https:' ||
      !start.hostname.endsWith('.supabase.co')
    ) {
      throw new Error('Not a Supabase project');
    }
    const verifier = randomBytes(48).toString('base64url');
    start.search = new URLSearchParams({
      provider: 'google',
      redirect_to: ADDRESS,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 's256',
    }).toString();

    let server: Server | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const code = await new Promise<string | null>((resolve, reject) => {
        // Given up, or tried again
        stop = () => resolve(null);
        timer = setTimeout(stop, TIMEOUT);
        server = createServer((req, res) => {
          const { pathname, searchParams } = new URL(req.url ?? '/', ADDRESS);
          const found = searchParams.get('code');
          const failed = searchParams.has('error');
          if (pathname !== '/' || (!found && !failed)) {
            res.writeHead(404).end();
            return;
          }
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            Connection: 'close',
          });
          res.end(
            found
              ? page('You can close this', 'Reimi is logging you in.')
              : page('That didn’t work', 'Go back to Reimi and try again.'),
          );
          if (found) resolve(found);
          else reject(new Error('Refused'));
        });
        server.on('error', reject);
        server.listen(PORT, '127.0.0.1', () => {
          shell.openExternal(start.toString()).catch(reject);
        });
      });
      if (!code) return null;
      const window = BrowserWindow.fromWebContents(event.sender);
      if (window?.isMinimized()) window.restore();
      window?.focus();
      return { code, verifier };
    } finally {
      clearTimeout(timer);
      server?.close();
    }
  };

  ipcMain.handle('sign-in', (event, project: unknown) => {
    // One at a time, as they need the same port
    stop();
    const next = last.then(() => signIn(event, project));
    last = next.catch(() => {});
    return next;
  });

  ipcMain.on('stop-sign-in', () => stop());
}
