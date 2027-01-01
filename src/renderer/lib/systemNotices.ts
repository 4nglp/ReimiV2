import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SystemNotice } from '../../main/notices';
import { circle, inCircle } from './circle';
import { passOn, seeNotices } from './notices';
import { sourcesOf } from './pictures';
import { Notice, prefs } from './store';

/* While another app is in front, Windows shows what would slide in here. */

const SIZE = 128;
/** One without its picture is better than a late one. */
const MAX_WAIT = 2500;

/** What it says; Windows has only a title and a text */
export function saidOf({ kind, title, note = '', text }: Notice) {
  if (kind === 'mention') {
    return { title: `${title} ${note.toLowerCase()}`, text };
  }
  if (kind === 'together') {
    return { title: `${title} asks you to ${note.toLowerCase()}`, text };
  }
  // "3 messages", of which only the last is shown
  const several = kind === 'message' && /^\d/.test(note);
  return { title: several ? `${title}, ${note}` : title, text };
}

/** Only what a person wrote makes a sound. */
export const isQuiet = ({ kind }: Notice) =>
  kind !== 'message' && kind !== 'mention' && kind !== 'together';

async function draw(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No picture: ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob());
  // A square of it; what is tall has its face at the top.
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  canvas
    .getContext('2d')!
    .drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      0,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE,
    );
  bitmap.close();
  return canvas.toDataURL('image/png');
}

/** Of the person or the title, from the first place that has it */
async function pictureOf({ username, coverURL }: Notice) {
  const person = username
    ? inCircle(circle.get()?.people, username)?.picture
    : undefined;
  const all = person?.startsWith('data:')
    ? [person]
    : sourcesOf(person ?? coverURL);
  for (let i = 0; i < all.length; i += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return await draw(all[i]);
    } catch {
      // The next one
    }
  }
  return undefined;
}

const ipc = () => window.electron?.ipcRenderer;

/** `false` when it has to be shown here */
async function tellSystem(notice: Notice) {
  if (!prefs.get().notifySystem || document.hasFocus()) return false;
  const picture = await Promise.race([
    pictureOf(notice),
    new Promise<undefined>((resolve) => {
      setTimeout(resolve, MAX_WAIT);
    }),
  ]);
  // Back meanwhile
  if (document.hasFocus()) return false;
  const what: SystemNotice = {
    id: notice.id,
    ...saidOf(notice),
    picture,
    quiet: isQuiet(notice),
  };
  return (await ipc()?.invoke('notice', what)) === true;
}

/** Where each of them leads */
const paths = new Map<string, string>();

/** Mounted once: a click there opens what it is about */
export function useSystemNotices() {
  // It is another one on every page.
  const go = useNavigate();
  const navigate = useRef(go);
  navigate.current = go;
  useEffect(() => {
    passOn.show = async (notice) => {
      paths.set(notice.id, notice.path);
      return tellSystem(notice);
    };
    passOn.drop = (ids) => {
      const known = ids.filter((id) => paths.delete(id));
      if (known.length) ipc()?.sendMessage('drop-notices', known);
    };
    const stop = ipc()?.on('notice-opened', (id) => {
      const path = paths.get(String(id));
      if (!path) return;
      paths.delete(String(id));
      seeNotices((one) => one.id === id);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(console.error);
      }
      navigate.current(path);
    });
    return () => {
      stop?.();
      passOn.show = undefined;
      passOn.drop = undefined;
    };
  }, []);
}
