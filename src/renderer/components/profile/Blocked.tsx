import { useEffect } from 'react';
import { say } from '../ui/Toast';
import { block } from '../../lib/circle';
import { getBlocks } from '../../lib/people';
import { useLoad } from '../../lib/load';

/** Those one blocked, to take it back; nothing while there are none */
export default function Blocked() {
  const { data, refresh } = useLoad('blocks', getBlocks);
  useEffect(() => {
    refresh();
  }, [refresh]);
  if (!data?.length) return null;

  const unblock = async (username: string) => {
    if (await block(username, false)) say(`@${username} is unblocked`);
    refresh();
  };
  return (
    <section aria-label="Blocked" className="mt-10">
      <h2 className="mb-1 font-heading text-2xl font-semibold">
        Blocked
        <span className="ms-3 text-base font-normal tabular-nums text-muted">
          {data.length}
        </span>
      </h2>
      <p className="mb-3 text-sm text-muted">
        They can&apos;t see your profile or follow you, and aren&apos;t told.
      </p>
      <ul className="max-w-xl">
        {data.map(({ username, name }) => (
          <li key={username} className="flex items-center gap-4 py-2">
            <span className="min-w-0 flex-1 truncate">
              <bdi className="font-medium">{name}</bdi>{' '}
              <span className="text-sm text-muted">@{username}</span>
            </span>
            <button
              type="button"
              onClick={() => unblock(username)}
              className="btn btn-quiet h-10"
            >
              Unblock
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
