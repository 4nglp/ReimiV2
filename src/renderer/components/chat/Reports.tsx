import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../profile/Avatar';
import Menu from '../ui/Menu';
import { Message } from '../ui/States';
import { say } from '../ui/Toast';
import {
  MUTES,
  Reported,
  chats,
  getReports,
  lookForChats,
  mute,
  removeMessage,
  settle,
} from '../../lib/chat';
import { ago } from '../../lib/text';

/** For moderators: the messages that were reported and not looked at yet */
export default function Reports() {
  const count = chats.use()?.reports;
  const [all, setAll] = useState<Reported[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [muting, setMuting] = useState<{
    at: { x: number; y: number };
    one: Reported;
  } | null>(null);
  const close = useCallback(() => setMuting(null), []);

  const look = useCallback(async () => {
    try {
      setAll(await getReports());
      setFailed(false);
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
  }, []);
  // Also when another comes in
  useEffect(() => {
    look();
  }, [look, count]);

  const done = async (work: () => Promise<unknown>, id: number) => {
    try {
      await work();
      setAll((now) => now && now.filter((one) => one.id !== id));
      lookForChats();
    } catch (error) {
      console.error(error);
      say("That didn't work. Try again in a minute.");
    }
  };
  const silence = async (one: Reported, hours: number | null) => {
    if (!(await mute(one.username, hours))) return;
    say(
      hours === 0
        ? `@${one.username} can write again`
        : `@${one.username} is muted`,
    );
    look();
  };

  let content;
  if (failed && !all) {
    content = (
      <Message
        title="Reports couldn't be loaded"
        action={
          <button type="button" className="btn btn-primary" onClick={look}>
            Try again
          </button>
        }
      >
        Only moderators can see them.
      </Message>
    );
  } else if (all && !all.length) {
    content = (
      <Message title="Nothing to look at">
        Messages that people report show up here.
      </Message>
    );
  } else {
    content = (
      <ul className="max-w-3xl divide-y divide-line/70">
        {all?.map((one) => (
          <li key={one.id} className="py-5">
            <div className="flex gap-3">
              <Avatar
                src={one.picture}
                name={one.name}
                className="h-10 w-10 shrink-0 !rounded-lg !bg-surface [&_bdi]:text-base"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate leading-5">
                  <Link
                    to={`/people/${one.username}`}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    <bdi>{one.name}</bdi>
                  </Link>{' '}
                  <span className="text-sm text-muted">
                    @{one.username},{' '}
                    {one.everyone ? 'to everyone' : 'to a friend'}
                  </span>
                </p>
                <p
                  dir="auto"
                  className="mt-1 select-text overflow-clip whitespace-pre-wrap text-[15px] leading-6 [overflow-wrap:anywhere]"
                >
                  {one.words}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {one.reasons.join(', ')}.{' '}
                  {one.count === 1 ? '1 report' : `${one.count} reports`},{' '}
                  {ago(one.at)}
                </p>
                <div className="mt-3 flex gap-2">
                  {one.everyone && (
                    <button
                      type="button"
                      className="btn btn-primary h-10"
                      onClick={() => done(() => removeMessage(one.id), one.id)}
                    >
                      Delete it
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-quiet h-10"
                    onClick={() => done(() => settle(one.id), one.id)}
                  >
                    {one.everyone ? "It's fine" : 'Done'}
                  </button>
                  {!one.mod && (
                    <button
                      type="button"
                      data-menu={one.muted ? undefined : true}
                      aria-haspopup={one.muted ? undefined : 'menu'}
                      className="btn btn-quiet h-10"
                      onClick={(e) => {
                        if (one.muted) {
                          silence(one, 0);
                          return;
                        }
                        const box = e.currentTarget.getBoundingClientRect();
                        setMuting({
                          at: { x: box.left, y: box.bottom + 8 },
                          one,
                        });
                      }}
                    >
                      {one.muted ? 'Unmute' : 'Mute'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section
      aria-label="Reports"
      className="min-w-0 flex-1 overflow-y-auto overscroll-contain px-8 pb-10"
    >
      <h2 className="pb-3 pt-3 text-lg font-semibold">Reports</h2>
      {content}
      {muting && (
        <Menu
          at={muting.at}
          title={`Mute @${muting.one.username}`}
          detail="In the chat of everyone"
          onClose={close}
          items={MUTES.map(({ label, hours }) => ({
            label,
            onSelect: () => silence(muting.one, hours),
          }))}
        />
      )}
    </section>
  );
}
