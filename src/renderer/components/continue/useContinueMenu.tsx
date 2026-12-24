import { MouseEvent, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Menu from '../ui/Menu';
import { Going, withNewest } from '../../lib/continue';

const aboutOf = ({ kind, key }: Going) => {
  if (kind === 'manga') return 'All chapters';
  return /(^|\/)movies\//.test(key) ? 'About this movie' : 'All episodes';
};

/** Opens from a `data-menu` button, or with a right click on the card */
export default function useContinueMenu() {
  const navigate = useNavigate();
  const [open, setOpen] = useState<{
    item: Going;
    at: { x: number; y: number };
  } | null>(null);
  const close = useCallback(() => setOpen(null), []);

  const openMenu = (e: MouseEvent, item: Going) => {
    e.preventDefault();
    const box = (e.target as HTMLElement)
      .closest('[data-menu]')
      ?.getBoundingClientRect();
    setOpen({
      item,
      at: box
        ? { x: box.left, y: box.bottom + 8 }
        : { x: e.clientX, y: e.clientY },
    });
  };

  const menu = open && (
    <Menu
      at={open.at}
      title={open.item.title}
      detail={withNewest(open.item)}
      onClose={close}
      items={[
        {
          label: aboutOf(open.item),
          onSelect: () => navigate(open.item.about),
        },
        {
          label: 'Remove from history',
          onSelect: open.item.hide,
        },
      ]}
    />
  );
  return { openMenu, openKey: open?.item.key, menu };
}
