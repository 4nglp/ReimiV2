import { Prefs } from '../../lib/store';

/* What the readers' panels and Settings both offer */

export type View = 'screen' | 'width' | 'strip';

export const VIEWS: { value: View; label: string }[] = [
  { value: 'screen', label: 'Fit page' },
  { value: 'width', label: 'Fit width' },
  { value: 'strip', label: 'Strip' },
];

export const viewOf = ({ mode, fit }: Pick<Prefs, 'mode' | 'fit'>): View =>
  mode === 'strip' ? 'strip' : fit;

/** A strip has no fit, so the last one stays. */
export const asView = (view: View): Partial<Prefs> =>
  view === 'strip' ? { mode: 'strip' } : { mode: 'paged', fit: view };

export const SIDES: { value: Prefs['forward']; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
];

export const SPACINGS = [
  { value: 1.8, label: 'Tight' },
  { value: 2.1, label: 'Normal' },
  { value: 2.5, label: 'Loose' },
];

export const WIDTHS = [
  { value: 600, label: 'Narrow' },
  { value: 760, label: 'Normal' },
  { value: 1000, label: 'Wide' },
];
