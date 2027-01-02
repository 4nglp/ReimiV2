/*
 * The site refuses whoever asks for more than about 16 pages at once, and lets
 * go some 14 seconds later. So everything goes through here: a few at once,
 * then as many as fit, and what someone waits for before what can wait.
 */

const WINDOW = 10_000;
/**
 * How many of each there may be by then, so that there is always room for what
 * matters more: a page that is opened, the names of its chapters, the rest
 */
const MOST = { now: 12, soon: 10, later: 6 };
export type When = keyof typeof MOST;
const ORDER: When[] = ['now', 'soon', 'later'];
const REFUSED = 429;
const PAUSE = 15_000;
const TRIES = 3;

type Waiting = { when: When; start: () => void };
let waiting: Waiting[] = [];
let started: number[] = [];
let notBefore = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Those asked for first come first, among the same kind. */
function nextOne() {
  const [when] = ORDER.filter((kind) =>
    waiting.some((other) => other.when === kind),
  );
  return waiting.find((other) => other.when === when)!;
}

function next() {
  clearTimeout(timer);
  const now = Date.now();
  started = started.filter((at) => now - at < WINDOW);
  while (waiting.length && now >= notBefore) {
    const one = nextOne();
    if (started.length >= MOST[one.when]) break;
    waiting = waiting.filter((other) => other !== one);
    started.push(now);
    one.start();
  }
  if (waiting.length) {
    // When the oldest one counts no more, or the site lets go again
    const free = started.length ? started[0] + WINDOW : now;
    timer = setTimeout(next, Math.max(free, notBefore, now + 50) - now);
  }
}

const turn = (when: When) =>
  new Promise<void>((resolve) => {
    waiting.push({ when, start: resolve });
    next();
  });

export default async function paced(
  address: string,
  when: When = 'now',
  tries = TRIES,
): Promise<Response> {
  await turn(when);
  const res = await fetch(address);
  if (res.status !== REFUSED || tries <= 1) return res;
  notBefore = Date.now() + PAUSE;
  return paced(address, when, tries - 1);
}
