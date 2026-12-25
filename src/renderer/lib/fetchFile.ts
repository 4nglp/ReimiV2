/** Longer than this and it is asked for again */
const TOO_LONG = 60_000;

/** A picture, whole. Fails with "gone" when the site doesn't have it. */
export default async function fetchFile(url: string, stopped?: AbortSignal) {
  const request = new AbortController();
  const cancel = () => request.abort();
  stopped?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, TOO_LONG);
  try {
    const res = await fetch(url, { signal: request.signal });
    if (res.status === 404 || res.status === 410) throw new Error('gone');
    if (!res.ok) throw new Error(`Responded ${res.status}`);
    const type = res.headers.get('content-type') ?? '';
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length || /^text\/|json/.test(type)) {
      throw new Error('Not a picture');
    }
    return bytes;
  } finally {
    clearTimeout(timer);
    stopped?.removeEventListener('abort', cancel);
  }
}
