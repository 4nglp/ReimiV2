import { useEffect, useState } from 'react';
import FoundPerson from './FoundPerson';
import Dialog from '../ui/Dialog';
import Segmented from '../ui/Segmented';
import { circle, inCircle, relationOf } from '../../lib/circle';
import { Side, useCircleOf } from '../../lib/people';
import { publicPage } from '../../lib/store';

const NOBODY: Record<Side, string> = {
  followers: 'Nobody follows them yet.',
  following: "They don't follow anyone yet.",
};
const NOBODY_YET: Record<Side, string> = {
  followers: 'Nobody follows you yet.',
  following: "You don't follow anyone yet. Search for someone under People.",
};

function List({
  username,
  side,
  count,
  onDone,
}: {
  username: string;
  side: Side;
  count: number;
  onDone: () => void;
}) {
  const { data, error, retry } = useCircleOf(username, side);
  const around = circle.use()?.people;
  const mine = publicPage.use()?.username;
  if (error) {
    return (
      <div className="text-muted">
        <p>They couldn&apos;t be loaded.</p>
        <button
          type="button"
          onClick={retry}
          className="btn mt-3 bg-ink/10 text-ink hover:bg-ink/20"
        >
          Try again
        </button>
      </div>
    );
  }
  if (!data) {
    return (
      <div aria-busy className="space-y-3">
        {Array.from({ length: Math.min(4, count || 1) }, (_, i) => (
          <div key={i} className="flex items-center gap-4 py-2">
            <div className="skeleton h-16 w-16 !rounded-lg" />
            <div className="skeleton h-4 w-40" />
          </div>
        ))}
      </div>
    );
  }
  if (!data.length) {
    return (
      <p className="leading-7 text-muted">
        {(username === mine ? NOBODY_YET : NOBODY)[side]}
      </p>
    );
  }
  return (
    <>
      <ul className="-mx-3">
        {data.map((person) => (
          <FoundPerson
            key={person.username}
            person={person}
            note={
              person.username === mine
                ? 'you'
                : relationOf(inCircle(around, person.username)).toLowerCase()
            }
            onOpen={onDone}
          />
        ))}
      </ul>
      {count > data.length && (
        <p className="mt-3 text-sm text-muted">
          The {data.length} newest are shown.
        </p>
      )}
    </>
  );
}

/** How many follow someone and whom they follow; a click says who they are */
export default function Followers({
  username,
  followers,
  following,
}: {
  username: string;
  followers: number;
  following: number;
}) {
  const [side, setSide] = useState<Side>('followers');
  const [open, setOpen] = useState(false);
  // It stays while it fades out, and isn't asked for before it is opened.
  const [used, setUsed] = useState(false);
  const close = () => setOpen(false);
  useEffect(() => {
    if (open) setUsed(true);
  }, [open]);
  const counts = { followers, following };
  const label = (which: Side) =>
    which === 'followers' && followers === 1 ? 'follower' : which;

  return (
    <>
      <p className="mt-2 flex gap-6">
        {(['followers', 'following'] as const).map((which) => (
          <button
            key={which}
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              setSide(which);
              setOpen(true);
            }}
            className="rounded-sm text-muted underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline"
          >
            <span className="font-semibold tabular-nums text-ink">
              {counts[which].toLocaleString('en')}
            </span>{' '}
            {label(which)}
          </button>
        ))}
      </p>
      <Dialog open={open} onClose={close} title={`@${username}`}>
        {used && (
          <>
            <Segmented<Side>
              label="Which people"
              value={side}
              options={[
                { value: 'followers', label: 'Followers' },
                { value: 'following', label: 'Following' },
              ]}
              onChange={setSide}
            />
            <div className="mt-4 h-[min(420px,50vh)] overflow-y-auto overscroll-contain px-3 -mx-3">
              <List
                key={side}
                username={username}
                side={side}
                count={counts[side]}
                onDone={close}
              />
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
