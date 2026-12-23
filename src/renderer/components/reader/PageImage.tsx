import { CSSProperties, useState } from 'react';
import { LoadedPage } from '../../lib/chapterImages';

type PageImageProps = {
  page: LoadedPage;
  number: number;
  style?: CSSProperties;
  className?: string;
  /** A page that failed earlier loaded after all */
  onRecover: (size: { w: number; h: number }) => void;
};

export default function PageImage({
  page,
  number,
  style,
  className = '',
  onRecover,
}: PageImageProps) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(!!page.failed);

  if (failed) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-lg">Page {number} didn&apos;t load</p>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={(e) => {
            e.stopPropagation();
            setAttempt(attempt + 1);
            setFailed(false);
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <img
      key={attempt}
      src={page.src}
      alt={`Page ${number}`}
      draggable={false}
      style={style}
      className={className}
      onLoad={({ currentTarget: img }) => {
        if (!page.size) {
          onRecover({ w: img.naturalWidth, h: img.naturalHeight });
        }
      }}
      onError={() => setFailed(true)}
    />
  );
}
