/** What was committed, put in by webpack when the app is built */
export type Change = { day: string; text: string };

declare const APP_VERSION: string;
declare const LAST_CHANGES: Change[];

export const version = typeof APP_VERSION === 'undefined' ? '' : APP_VERSION;
export const changes = typeof LAST_CHANGES === 'undefined' ? [] : LAST_CHANGES;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const dayOf = (day: string) =>
  new Date(`${day}T00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

/** Those of the same day together, in the order they come */
export function byDay(list: Change[]) {
  const days: { day: string; texts: string[] }[] = [];
  list.forEach((change) => {
    const day = dayOf(change.day);
    const last = days[days.length - 1];
    if (last?.day === day) last.texts.push(capital(change.text));
    else days.push({ day, texts: [capital(change.text)] });
  });
  return days;
}
