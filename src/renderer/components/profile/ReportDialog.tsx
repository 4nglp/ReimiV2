import { FormEvent, useEffect, useState } from 'react';
import Dialog from '../ui/Dialog';
import { say } from '../ui/Toast';
import { REASONS, Reason, report } from '../../lib/people';

/** Tells whoever runs Reimi of a profile that shouldn't be there */
export default function ReportDialog({
  username,
  open,
  onClose,
}: {
  username: string;
  open: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<Reason>('name');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (open) setFailed(false);
  }, [open]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      await report(username, reason);
      say('Thank you, it was reported');
      onClose();
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <Dialog open={open} onClose={onClose} title={`Report @${username}`}>
      <form onSubmit={send}>
        <fieldset>
          <legend className="mb-2 text-muted">What is wrong with it?</legend>
          {(Object.keys(REASONS) as Reason[]).map((key) => (
            <label
              key={key}
              htmlFor={`report-${key}`}
              className="-mx-2 flex h-11 cursor-pointer items-center gap-3 rounded-lg px-2 transition-colors duration-150 hover:bg-ink/[0.06]"
            >
              <input
                id={`report-${key}`}
                type="radio"
                name="reason"
                checked={reason === key}
                onChange={() => setReason(key)}
                className="h-4 w-4 accent-ink"
              />
              {REASONS[key]}
            </label>
          ))}
        </fieldset>
        <p role="status" className="min-h-6 pt-2 text-[13px] text-muted">
          {failed
            ? "It couldn't be sent. Try again in a minute."
            : "They aren't told who reported them."}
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
