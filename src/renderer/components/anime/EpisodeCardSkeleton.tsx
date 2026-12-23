export default function EpisodeCardSkeleton({
  wide = false,
}: {
  wide?: boolean;
}) {
  return (
    <div aria-hidden>
      <div
        className={`skeleton w-full rounded-md ${wide ? 'aspect-video' : 'aspect-[2/3]'}`}
      />
      <div className="skeleton mt-3 h-4 w-3/4 rounded-sm" />
      <div className="skeleton mt-2 h-3 w-1/3 rounded-sm" />
    </div>
  );
}
