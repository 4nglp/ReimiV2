import { useEffect, useRef, useState } from 'react';
import BannerDialog from './BannerDialog';
import EditDialog from './EditDialog';
import PickDialog from './PickDialog';
import { OpenDialog, dialogs } from './dialogs';

const close = () => dialogs.set(null);

/** Mounted once; the sidebar, the library and the title pages open them. */
export default function CategoryDialogs() {
  const wanted = dialogs.use();
  // What it says stays while it fades out, and each one starts afresh.
  const [shown, setShown] = useState<OpenDialog | null>(null);
  const count = useRef(0);
  useEffect(() => {
    if (!wanted) return;
    count.current += 1;
    setShown(wanted);
  }, [wanted]);

  if (!shown) return null;
  const open = wanted === shown;
  if (shown.kind === 'banner') {
    return (
      <BannerDialog
        key={count.current}
        open={open}
        name={shown.name}
        onClose={close}
      />
    );
  }
  return shown.kind === 'edit' ? (
    <EditDialog
      key={count.current}
      open={open}
      name={shown.name}
      paths={shown.paths}
      onClose={close}
    />
  ) : (
    <PickDialog
      key={count.current}
      open={open}
      path={shown.path}
      onClose={close}
    />
  );
}
