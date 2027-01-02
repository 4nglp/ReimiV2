import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Dialog from './ui/Dialog';
import useQuietMoment from '../lib/quietMoment';
import { sawNews, unseenNews } from '../lib/whatsNew';

/** Mounted once: says what is new, the first time the app opens after an update */
export default function WhatsNew() {
  const navigate = useNavigate();
  const [news] = useState(unseenNews);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);

  useQuietMoment(news.length > 0 && !seen, () => setOpen(true));
  if (!news.length) return null;

  const close = () => {
    setOpen(false);
    setSeen(true);
    sawNews();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={`What’s new in Reimi ${news[0].version}`}
    >
      {news.map(({ version, items }, i) => (
        <section key={version} aria-label={`Reimi ${version}`}>
          {i > 0 && (
            <h3 className="mb-3 mt-7 text-sm text-muted">In {version}</h3>
          )}
          <ul className="space-y-4">
            {items.map(({ title, text }) => (
              <li key={title}>
                <p className="font-semibold leading-6">{title}</p>
                <p className="mt-0.5 text-[15px] leading-6 text-ink/75">
                  {text}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="mt-7 flex justify-end gap-2">
        <button
          type="button"
          className="btn bg-ink/10 hover:bg-ink/20"
          onClick={() => {
            close();
            navigate('/settings?to=about');
          }}
        >
          All changes
        </button>
        <button type="button" className="btn btn-primary" onClick={close}>
          Continue
        </button>
      </div>
    </Dialog>
  );
}
