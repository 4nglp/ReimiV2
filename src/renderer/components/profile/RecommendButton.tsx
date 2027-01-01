import { useId, useState } from 'react';
import Avatar from './Avatar';
import Dialog from '../ui/Dialog';
import { Known, circle, isFriend } from '../../lib/circle';
import { online } from '../../lib/online';
import { MOST_NOTE } from '../../lib/people';
import { SeriesItem } from '../../lib/store';
import { recommend } from '../../lib/tips';

type State = 'busy' | 'sent';

function Friend({
  friend,
  state,
  onSend,
}: {
  friend: Known;
  state?: State;
  onSend: () => void;
}) {
  return (
    <li className="flex items-center gap-3 py-2">
      <Avatar
        src={friend.picture}
        name={friend.name}
        className="h-11 w-11 !rounded-lg !bg-line [&_bdi]:text-lg"
      />
      <span className="min-w-0 flex-1 leading-5">
        <bdi className="block truncate font-medium">{friend.name}</bdi>
        <span className="block truncate text-sm text-muted">
          @{friend.username}
        </span>
      </span>
      <button
        type="button"
        disabled={!!state}
        onClick={onSend}
        className={`btn h-10 min-w-24 ${state ? 'bg-ink/10' : 'btn-primary'}`}
      >
        {state === 'sent' ? 'Sent' : 'Send'}
      </button>
    </li>
  );
}

/** On a title's page, for those who have friends */
export default function RecommendButton({ item }: { item: SeriesItem }) {
  const friends = (circle.use()?.people ?? []).filter(isFriend);
  const isOnline = online.use();
  const [open, setOpen] = useState(false);
  const [states, setStates] = useState<Record<string, State | undefined>>({});
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  const noteId = useId();
  if (!isOnline || (!friends.length && !open)) return null;

  const send = async (friend: Known) => {
    const set = (state?: State) =>
      setStates((all) => ({ ...all, [friend.username]: state }));
    setProblem('');
    set('busy');
    const wrong = await recommend(friend, item, note);
    setProblem(wrong);
    set(wrong ? undefined : 'sent');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setProblem('');
          setOpen(true);
        }}
        data-tour="recommend"
        className="btn btn-quiet"
      >
        Recommend
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Recommend to a friend"
      >
        <p className="mb-3 text-[15px] leading-6 text-muted">
          They see <bdi className="text-ink">{item.title}</bdi> in their
          library, and that it is from you.
        </p>
        <label htmlFor={noteId} className="mb-1.5 block text-sm font-medium">
          Message, if you like
        </label>
        <textarea
          id={noteId}
          dir="auto"
          rows={2}
          value={note}
          maxLength={MOST_NOTE}
          placeholder="Why they should try it"
          onChange={(e) => setNote(e.target.value)}
          className="field mb-3 !h-auto w-full resize-none py-2.5 leading-6"
        />
        <ul className="-mx-2 max-h-80 overflow-y-auto overscroll-contain px-2">
          {friends.map((friend) => (
            <Friend
              key={friend.username}
              friend={friend}
              state={states[friend.username]}
              onSend={() => send(friend)}
            />
          ))}
        </ul>
        <p role="status" className="mt-2 text-sm leading-6 empty:hidden">
          {problem}
        </p>
      </Dialog>
    </>
  );
}
