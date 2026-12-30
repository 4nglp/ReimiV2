import ChapterCard from './ChapterCard';
import Cover from '../ui/Cover';
import { HiddenName } from '../ui/Spoiler';
import { spoilerId, useHidden } from '../../lib/spoilers';
import { progress } from '../../lib/store';
import { ChapterLink } from '../../types';
import { chapterLabel, safeDecode, splitChapterTitle } from '../../lib/text';

export default function ChapterEnd({
  id,
  title,
  series,
  posterURL,
  next,
  onNext,
  onLeave,
}: {
  /** `<source>/<manga>` */
  id: string;
  title: string;
  series?: string;
  posterURL?: string;
  next?: ChapterLink;
  onNext: () => void;
  onLeave: () => void;
}) {
  const path = next ? safeDecode(next.path) : '';
  const read = progress.use()[id]?.read;
  const hidden = useHidden()(spoilerId(id, path), !read?.includes(path));
  const name = next && splitChapterTitle(next.title).name;
  return (
    <div className="flex min-h-[80vh] flex-col justify-center">
      <ChapterCard
        cover={
          <Cover
            src={posterURL ?? ''}
            title={series ?? ''}
            eager
            className="h-full w-full !rounded-lg"
          />
        }
        above={
          <>
            Finished <bdi>{chapterLabel(title)}</bdi>
          </>
        }
        heading={
          next ? <bdi>{chapterLabel(next.title)}</bdi> : "You're all caught up"
        }
        name={
          hidden && next && name ? (
            <HiddenName
              id={spoilerId(id, path)}
              label={chapterLabel(next.title)}
              name={name}
            />
          ) : (
            name
          )
        }
      >
        <div className="mt-8 flex flex-wrap gap-3">
          {next && (
            <button type="button" className="btn btn-primary" onClick={onNext}>
              Next chapter
            </button>
          )}
          <button
            type="button"
            className={`btn ${next ? 'btn-quiet' : 'btn-primary'}`}
            onClick={onLeave}
          >
            Back to details
          </button>
        </div>
      </ChapterCard>
    </div>
  );
}
