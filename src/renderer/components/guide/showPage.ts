import { pageTours } from './tours';
import { pageKind, startTour, stepsHere } from '../../lib/guide';

/** What is on the page one is on, without what this one doesn't have */
export default function showPage(pathname: string) {
  const kind = pageKind(pathname);
  startTour(`page ${kind}`, stepsHere(pageTours[kind] ?? []));
}
