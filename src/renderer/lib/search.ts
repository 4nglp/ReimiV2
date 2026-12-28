import { normalize } from './anilist';
import { safeDecode } from './text';
import { SourceKind } from '../sources/shown';

/* Where the search in the top bar looks, and how `/` says it */

export type Scope = {
  id: string;
  name: string;
  /** What it is, across from its name */
  note?: string;
  /** Of its page. The app's own filter what they show, through `?q=`. */
  to: string;
  own: boolean;
  /** What it can be called after a `/` */
  names: string[];
};

export const EVERYWHERE: Scope = {
  id: 'all',
  name: 'Everywhere',
  note: 'Every source',
  to: '/search',
  own: false,
  names: ['everywhere', 'all'],
};

const own = (id: string, name: string, to: string, note?: string): Scope => ({
  id,
  name,
  note,
  to,
  own: true,
  names: [name.toLowerCase()],
});

export const LIBRARY = own('library', 'Library', '/');
export const FAVORITES = own('favorites', 'Favorites', '/favorites');
export const PEOPLE = own('people', 'People', '/people');
export const categoryScope = (name: string) =>
  own(
    `category:${name}`,
    name,
    `/category/${encodeURIComponent(name)}`,
    'Category',
  );

/** Two sources can have one name, for their manga and their novels. */
export const sourceLabel = (name: string, kind: SourceKind) =>
  kind === 'Novels' && !/novel/i.test(name) ? `${name} novels` : name;

export function sourceScope(id: string, name: string, kind: SourceKind): Scope {
  const label = sourceLabel(name, kind);
  return {
    id,
    name: label,
    note: kind,
    to: `/${id}`,
    own: false,
    names: [...new Set([id, label.toLowerCase()])],
  };
}

export type Command = {
  /** Said in full, with what to look for there */
  scope?: Scope;
  query: string;
  /** Otherwise those it could become */
  options: Scope[];
};

/** Reads "/3asq solo". Of names that begin alike, the longest one counts. */
export function readCommand(text: string, scopes: Scope[]): Command {
  const said = text.replace(/^\//, '').trimStart();
  const wanted = said.toLowerCase();
  const all = scopes.flatMap((scope) =>
    scope.names.map((name) => ({ scope, name })),
  );
  const options = [
    ...new Set(
      [
        ...all.filter(({ name }) => name.startsWith(wanted)),
        ...all.filter(({ name }) => name.includes(wanted.trim())),
      ].map(({ scope }) => scope),
    ),
  ];
  const [full] = all
    .filter(({ name }) => wanted.startsWith(`${name} `))
    .sort((a, b) => b.name.length - a.name.length);
  // "/my " may still become "/my list".
  const open = all.some(({ name }) => name.startsWith(wanted));
  if (full && !open) {
    return {
      scope: full.scope,
      query: said.slice(full.name.length).trimStart(),
      options: [],
    };
  }
  return { query: '', options };
}

/** Which of them the page that is open belongs to */
export function scopeAt(pathname: string, scopes: Scope[]): Scope {
  const [, first = '', second = ''] = pathname.split('/');
  const id =
    first === 'category'
      ? `category:${safeDecode(second)}`
      : first || 'library';
  return (
    scopes.find((scope) => scope.id === (id === 'search' ? 'all' : id)) ??
    LIBRARY
  );
}

/** Every word has to be in the title, in any order */
export function matches(title: string, query: string) {
  const name = normalize(title);
  return query.split(/\s+/).every((word) => name.includes(normalize(word)));
}
