import { Link } from 'react-router-dom';
import { useStatus } from '../../lib/presence';

const VERBS = { watching: 'Watching', reading: 'Reading' };

/** Whether someone one follows is online, and what they watch or read */
export default function Status({
  username,
  linked = false,
  className = '',
}: {
  username: string;
  /** The title leads to its page; not inside of another link */
  linked?: boolean;
  className?: string;
}) {
  const doing = useStatus(username);
  if (doing === undefined) return null;
  return (
    <span className={`flex min-w-0 items-center gap-2 ${className}`}>
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-ink" />
      <span className="min-w-0 truncate">
        {doing ? (
          <>
            {VERBS[doing.kind]}{' '}
            {linked ? (
              <Link
                to={doing.path}
                className="font-medium underline-offset-4 hover:underline"
              >
                <bdi>{doing.title}</bdi>
              </Link>
            ) : (
              <bdi className="font-medium">{doing.title}</bdi>
            )}
            {doing.note && (
              <>
                , <bdi>{doing.note}</bdi>
              </>
            )}
          </>
        ) : (
          'Online'
        )}
      </span>
    </span>
  );
}
