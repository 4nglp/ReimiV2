import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Menu from '../ui/Menu';
import { MoreIcon } from '../ui/icons';
import { sayUndo } from '../ui/Toast';
import { block, circle, follow, inCircle } from '../../lib/circle';
import { Found } from '../../lib/people';
import { tips } from '../../lib/tips';

/** What one seldom needs on someone's profile: to report or block them */
export default function PersonMenu({
  person,
  onReport,
}: {
  person: Found;
  onReport: () => void;
}) {
  const navigate = useNavigate();
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const close = useCallback(() => setAt(null), []);
  const { username, name, bio, picture } = person;

  const stop = async () => {
    const followed = inCircle(circle.get()?.people, username)?.follows;
    if (!(await block(username, true))) return;
    // What they recommended is gone too.
    tips.set(tips.get().filter((one) => one.username !== username));
    navigate('/people');
    sayUndo(`@${username} is blocked`, async () => {
      if ((await block(username, false)) && followed) {
        follow({ username, name, bio, picture }, true);
      }
    });
  };

  return (
    <>
      <button
        type="button"
        data-menu
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={!!at}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setAt({ x: box.left, y: box.bottom + 8 });
        }}
        className="btn btn-quiet btn-icon"
      >
        <MoreIcon aria-hidden className="h-5 w-5" />
      </button>
      {at && (
        <Menu
          at={at}
          title={`@${username}`}
          onClose={close}
          items={[
            { label: 'Report', onSelect: onReport },
            { label: 'Block', hold: true, onSelect: stop },
          ]}
        />
      )}
    </>
  );
}
