import ChapterCard from './ChapterCard';
import Cover from '../ui/Cover';
import { ChapterLink } from '../../types';
import { chapterLabel, splitChapterTitle } from '../../lib/text';

export default function ChapterEnd({
  title,
  series,
  posterURL,
  next,
  onNext,
  onLeave,
}: {
  title: string;
  series?: string;
  posterURL?: string;
  next?: ChapterLink;
  onNext: () => void;
  onLeave: () => void;
}) {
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
        name={next && splitChapterTitle(next.title).name}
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
