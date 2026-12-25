import { MouseEvent, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Menu from '../ui/Menu';
import { normalize } from '../../lib/anilist';
import { Title, searchTermOf } from '../../lib/profile';
import { library } from '../../lib/store';
import { isNovel, mangaSources } from '../../sources/manga';
import { animeSources } from '../../sources/anime';

/** In the order of the sidebar */
const sourcesOf = ({ type }: Title) =>
  type === 'ANIME'
    ? [
        ['anizone', animeSources.anizone],
        ['shahiid', animeSources.shahiid],
        ['animerco', animeSources.animerco],
      ]
    : ['atsumaru', 'despair', '3asq'].map((id) => [id, mangaSources[id].name]);

/** The manga sites are searched by every name, as each has its own. */
function searchPage(source: string, title: Title) {
  if (title.type === 'ANIME') {
    return `/${source}/search?q=${encodeURIComponent(searchTermOf(title.romaji))}`;
  }
  const query = new URLSearchParams({ q: title.name });
  [title.romaji, ...title.synonyms].forEach((name) =>
    query.append('also', name),
  );
  return `/${source}/search?${query}`;
}

/** Where it is in the library, when it has the same name there */
const keptAt = ({ type, romaji, name }: Title) => {
  const names = [romaji, name].map(normalize);
  return library
    .get()
    .find(
      ({ title, path }) =>
        path.includes('/manga/') === (type === 'MANGA') &&
        !isNovel(path) &&
        names.includes(normalize(title)),
    )?.path;
};

/** AniList knows the title, not where it is here, so the sources are searched. */
export default function useTitleMenu() {
  const navigate = useNavigate();
  const [open, setOpen] = useState<{
    title: Title;
    at: { x: number; y: number };
  } | null>(null);
  const close = useCallback(() => setOpen(null), []);

  const openMenu = (e: MouseEvent, title: Title) => {
    e.preventDefault();
    // Without a pointer it opens from the middle of the card.
    const box = e.currentTarget.getBoundingClientRect();
    setOpen({
      title,
      at: e.clientX
        ? { x: e.clientX, y: e.clientY }
        : { x: box.left + box.width / 2, y: box.top + box.height / 2 },
    });
  };

  const kept = open && keptAt(open.title);
  const menu = open && (
    <Menu
      at={open.at}
      title={open.title.name}
      detail={open.title.note}
      onClose={close}
      items={[
        ...(kept
          ? [{ label: 'Open from library', onSelect: () => navigate(kept) }]
          : []),
        ...sourcesOf(open.title).map(([id, name]) => ({
          label: `Find on ${name}`,
          onSelect: () => navigate(searchPage(id, open.title)),
        })),
        {
          label: 'Open on AniList',
          separated: true,
          onSelect: () => {
            window.open(
              `https://anilist.co/${open.title.type.toLowerCase()}/${open.title.id}`,
            );
          },
        },
      ]}
    />
  );
  return { openMenu, openId: open?.title.id, menu };
}
