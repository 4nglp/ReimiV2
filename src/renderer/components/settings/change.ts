import { Prefs, prefs } from '../../lib/store';

const change = (next: Partial<Prefs>) =>
  prefs.update((current) => ({ ...current, ...next }));
export default change;
