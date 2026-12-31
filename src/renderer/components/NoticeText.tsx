import Avatar from './profile/Avatar';
import Cover from './ui/Cover';
import { circle, inCircle } from '../lib/circle';
import { usePosters } from '../lib/posters';
import { Notice } from '../lib/store';

/** A picture and two lines, in an alert and in the bell's list */
export default function NoticeText({ notice }: { notice: Notice }) {
  const { kind, title, note, text, path, coverURL = '', username } = notice;
  const posterOf = usePosters();
  // Their own pictures are long, so they aren't kept with it.
  const people = circle.use()?.people;
  const person = username ? inCircle(people, username) : undefined;
  return (
    <>
      {username || kind === 'report' || kind === 'update' ? (
        <Avatar
          src={person?.picture ?? (coverURL || undefined)}
          name={title}
          className="h-12 w-12 shrink-0 !rounded-lg !bg-line [&_bdi]:text-lg"
        />
      ) : (
        <Cover
          src={posterOf(coverURL, path)}
          title={title}
          eager
          className="h-[60px] w-10 shrink-0 !rounded"
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2 leading-5">
          <bdi className="truncate text-[15px] font-semibold">{title}</bdi>
          {note && <span className="shrink-0 text-xs text-muted">{note}</span>}
        </span>
        <bdi
          className={`mt-0.5 text-sm leading-5 text-ink/75 ${
            kind === 'release'
              ? 'line-clamp-3 whitespace-pre-line'
              : 'line-clamp-2'
          }`}
        >
          {text}
        </bdi>
      </span>
    </>
  );
}
