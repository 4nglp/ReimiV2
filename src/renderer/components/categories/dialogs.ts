import createSignal from '../../lib/signal';
import { SeriesItem } from '../../lib/store';

/** Which window about categories is open; `CategoryDialogs` shows it */
export type OpenDialog =
  /** Without a name it makes a new one, with these titles in it already */
  | { kind: 'edit'; name?: string; paths?: string[] }
  /** The categories of one title */
  | { kind: 'pick'; path: string }
  /** The artwork of a category's page */
  | { kind: 'banner'; name: string };

export const dialogs = createSignal<OpenDialog | null>(null);

export const newCategory = (paths: string[] = []) =>
  dialogs.set({ kind: 'edit', paths });
export const editCategory = (name: string) =>
  dialogs.set({ kind: 'edit', name });
export const chooseBanner = (name: string) =>
  dialogs.set({ kind: 'banner', name });
export const pickCategories = ({ path }: Pick<SeriesItem, 'path'>) =>
  dialogs.set({ kind: 'pick', path });

export const routeOf = (name: string) =>
  `/category/${encodeURIComponent(name)}`;
