/*
 * What the sidebar closes by itself when the window is too low for all of it,
 * so that the categories are never out of sight. Whatever someone opened or
 * closed stays so.
 */

type Group = { kind: string; sources: { recommended?: boolean }[] };

/* As high as they are in a low window */
const ROW = 34;
const HEADING = 44;
/** The name on top, and Downloads, Settings and the profile below */
const FIXED = 210;
const MARGIN = 24;
/** Those over the sources, from Library to Chat */
const PAGES = 5;

/** The last ones first, until it fits. One to begin with is never hidden. */
export default function closedGroups(
  groups: Group[],
  categories: number,
  height: number,
  chosen: Record<string, boolean>,
): Set<string> {
  const closed = new Set(
    groups.filter(({ kind }) => chosen[kind]).map(({ kind }) => kind),
  );
  const rowsOf = ({ kind, sources }: Group) =>
    closed.has(kind)
      ? sources.filter(({ recommended }) => recommended).length
      : sources.length;
  const needed = () =>
    ROW * (PAGES + categories + groups.reduce((n, one) => n + rowsOf(one), 0)) +
    HEADING * (groups.length + 1) +
    MARGIN;
  [...groups].reverse().forEach(({ kind }) => {
    if (chosen[kind] === undefined && needed() > height - FIXED) {
      closed.add(kind);
    }
  });
  return closed;
}
