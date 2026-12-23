import { useEffect, useReducer, useSyncExternalStore } from 'react';

export type LoadedPage = {
  /** A local copy, or the site's own URL for a page that failed */
  src: string;
  size?: { w: number; h: number };
  failed?: boolean;
};

export type ChapterImages = {
  /** Finished pages, failed ones included */
  settled: number;
  /** 0 to 1, moving within pages too */
  fraction: number;
  /** The same for each page */
  parts: number[];
  /** Set once every page has settled */
  pages?: LoadedPage[];
  /** The source lists the chapter but no longer has its images */
  missing: boolean;
};

const CONCURRENCY = 6;
const ATTEMPTS = 2;
/** A download that receives nothing for this long is given up */
const STALL = 20_000;
/** This many failures and nothing loaded: the source lost the chapter */
const MISSING_AFTER = 3;
/** The chapter being read, the next one, and the previous one */
const KEEP = 3;

function measure(src: string) {
  return new Promise<{ w: number; h: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('Not an image'));
    img.src = src;
  });
}

class Job {
  state: ChapterImages = {
    settled: 0,
    fraction: 0,
    parts: [],
    missing: false,
  };

  private listeners = new Set<() => void>();

  private results: LoadedPage[] = [];

  private parts: number[];

  private next = 0;

  private abort = new AbortController();

  constructor(private urls: string[]) {
    this.parts = urls.map(() => 0);
    Array.from({ length: CONCURRENCY }, () => this.work());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get = () => this.state;

  inUse = () => this.listeners.size > 0;

  dispose() {
    this.abort.abort();
    this.results.forEach((page) => {
      if (!page.failed) URL.revokeObjectURL(page.src);
    });
  }

  private update() {
    const { length } = this.urls;
    const done = this.results.filter(Boolean);
    const failures = done.filter((page) => page.failed).length;
    this.state = {
      settled: done.length,
      fraction: this.parts.reduce((sum, part) => sum + part, 0) / length,
      parts: [...this.parts],
      pages: done.length === length ? this.results : undefined,
      missing:
        failures >= Math.min(MISSING_AFTER, length) && failures === done.length,
    };
    this.listeners.forEach((listener) => listener());
  }

  private async work(): Promise<void> {
    const index = this.next;
    if (
      index >= this.urls.length ||
      this.abort.signal.aborted ||
      this.state.missing
    ) {
      return;
    }
    this.next += 1;
    const page = await this.page(index, ATTEMPTS);
    if (this.abort.signal.aborted) {
      if (!page.failed) URL.revokeObjectURL(page.src);
      return;
    }
    this.results[index] = page;
    this.parts[index] = 1;
    this.update();
    await this.work();
  }

  private async page(index: number, attempts: number): Promise<LoadedPage> {
    const url = this.urls[index];
    try {
      const blob = await this.download(index);
      const src = URL.createObjectURL(blob);
      try {
        return { src, size: await measure(src) };
      } catch (err) {
        URL.revokeObjectURL(src);
        throw err;
      }
    } catch (err) {
      const gone = err instanceof Error && err.message === 'gone';
      if (gone || attempts <= 1 || this.abort.signal.aborted) {
        return { src: url, failed: true };
      }
      return this.page(index, attempts - 1);
    }
  }

  private async download(index: number) {
    const request = new AbortController();
    const cancel = () => request.abort();
    this.abort.signal.addEventListener('abort', cancel);
    let timer = setTimeout(cancel, STALL);
    try {
      const res = await fetch(this.urls[index], { signal: request.signal });
      if (res.status === 404 || res.status === 410) throw new Error('gone');
      if (!res.ok || !res.body) throw new Error(`Responded ${res.status}`);

      const expected = Number(res.headers.get('content-length')) || 0;
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      const read = async (): Promise<void> => {
        const { done, value } = await reader.read();
        if (done) return;
        clearTimeout(timer);
        timer = setTimeout(cancel, STALL);
        chunks.push(value);
        received += value.length;
        if (expected) {
          this.parts[index] = Math.min(0.99, received / expected);
          this.update();
        }
        await read();
      };
      await read();
      return new Blob(chunks, {
        type: res.headers.get('content-type') ?? undefined,
      });
    } finally {
      clearTimeout(timer);
      this.abort.signal.removeEventListener('abort', cancel);
    }
  }
}

const jobs = new Map<string, Job>();

/** Starts downloading a chapter, or returns the download already going */
export function loadChapterImages(key: string, urls: string[]) {
  const existing = jobs.get(key);
  if (existing) return existing;

  const job = new Job(urls);
  jobs.set(key, job);
  [...jobs].forEach(([other, old]) => {
    if (jobs.size > KEEP && other !== key && !old.inUse()) {
      old.dispose();
      jobs.delete(other);
    }
  });
  return job;
}

/** Drops a chapter with failures once it is closed, so reopening retries */
function release(key: string) {
  setTimeout(() => {
    const job = jobs.get(key);
    if (!job || job.inUse()) return;
    if (job.state.missing || job.state.pages?.some((page) => page.failed)) {
      job.dispose();
      jobs.delete(key);
    }
  });
}

const idle: ChapterImages = {
  settled: 0,
  fraction: 0,
  parts: [],
  missing: false,
};
const nothing = {
  subscribe: () => () => {},
  get: () => idle,
};

export function useChapterImages(key: string, urls?: string[]): ChapterImages {
  const job = urls?.length ? jobs.get(key) : undefined;
  const { subscribe, get } = job ?? nothing;
  const state = useSyncExternalStore(subscribe, get);
  // The first render after the page list arrives has no job to subscribe to.
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!urls?.length) return undefined;
    if (loadChapterImages(key, urls) !== job) rerender();
    return () => release(key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, urls]);
  return state;
}
