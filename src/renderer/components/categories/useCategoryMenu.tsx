import { MouseEvent, useCallback, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { chooseBanner, editCategory, routeOf } from './dialogs';
import Menu from '../ui/Menu';
import { sayUndo } from '../ui/Toast';
import { deleteCategory, isIn } from '../../lib/categories';
import { library } from '../../lib/store';
import { countSeries, safeDecode } from '../../lib/text';

/** Everything that can be done with a category, wherever it is shown */
export default function useCategoryMenu() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const series = library.use();
  const [open, setOpen] = useState<{
    name: string;
    at: { x: number; y: number };
  } | null>(null);
  const close = useCallback(() => setOpen(null), []);

  const openMenu = (e: MouseEvent, name: string) => {
    e.preventDefault();
    const box = (e.target as HTMLElement)
      .closest('[data-menu]')
      ?.getBoundingClientRect();
    setOpen({
      name,
      at: box
        ? { x: box.left, y: box.bottom + 8 }
        : { x: e.clientX, y: e.clientY },
    });
  };

  const name = open?.name ?? '';
  const inside = series.filter((item) => isIn(item, name)).length;
  const isHere = safeDecode(pathname) === `/category/${name}`;

  const remove = () => {
    const undo = deleteCategory(name);
    if (isHere) navigate('/', { replace: true });
    sayUndo(`${name} was deleted`, undo);
  };

  const menu = open && (
    <Menu
      at={open.at}
      title={name}
      detail={countSeries(inside)}
      onClose={close}
      items={[
        ...(isHere
          ? []
          : [{ label: 'Open', onSelect: () => navigate(routeOf(name)) }]),
        { label: 'Edit name and titles', onSelect: () => editCategory(name) },
        ...(inside
          ? [{ label: 'Change banner', onSelect: () => chooseBanner(name) }]
          : []),
        { label: 'Delete', separated: true, hold: true, onSelect: remove },
      ]}
    />
  );
  return { openMenu, openName: open?.name, menu };
}
