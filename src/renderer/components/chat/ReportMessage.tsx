import { FormEvent, useEffect, useState } from 'react';
import Dialog from '../ui/Dialog';
import { say } from '../ui/Toast';
import {
  MESSAGE_REASONS,
  Message,
  MessageReason,
  reportMessage,
} from '../../lib/chat';

/** Shows the moderators a message that shouldn't be there */
export default function ReportMessage({
  message,
  isPrivate,
  onClose,
}: {
  /** Nothing while it is closed */
  message: Message | null;
  isPrivate: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<MessageReason>('insults');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (message) setFailed(false);
  }, [message]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!message) return;
    setBusy(true);
    setFailed(false);
    try {
      await reportMessage(message.id, reason);
      say('Thank you, it was reported');
      onClose();
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    setBusy(false);
  };

  let note = "They aren't told who reported it.";
  if (isPrivate) {
    note = `The moderators see this message, and none of the others. ${note}`;
  }
  return (
    <Dialog open={!!message} onClose={onClose} title="Report this message">
      <form onSubmit={send}>
        <p
          dir="auto"
          className="mb-4 line-clamp-3 rounded-lg bg-ink/[0.06] px-3 py-2 text-[15px] leading-6 [overflow-wrap:anywhere]"
        >
          {message?.words}
        </p>
        <fieldset>
          <legend className="mb-2 text-muted">What is wrong with it?</legend>
          {(Object.keys(MESSAGE_REASONS) as MessageReason[]).map((key) => (
            <label
              key={key}
              htmlFor={`message-${key}`}
              className="-mx-2 flex h-11 cursor-pointer items-center gap-3 rounded-lg px-2 transition-colors duration-150 hover:bg-ink/[0.06]"
            >
              <input
                id={`message-${key}`}
                type="radio"
                name="message-reason"
                checked={reason === key}
                onChange={() => setReason(key)}
                className="h-4 w-4 accent-ink"
              />
              {MESSAGE_REASONS[key]}
            </label>
          ))}
        </fieldset>
        <p role="status" className="min-h-6 pt-2 text-[13px] text-muted">
          {failed ? "It couldn't be sent. Try again in a minute." : note}
        </p>
        <div className="mt-4 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn bg-ink/10 hover:bg-ink/20"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="btn btn-primary min-w-32"
          >
            Report
          </button>
        </div>
      </form>
    </Dialog>
  );
}
