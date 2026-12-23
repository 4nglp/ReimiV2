export default function EpisodeCardSkeleton() {
  return (
    <div aria-hidden>
      <div className="skeleton aspect-[2/3] w-full rounded-md" />
      <div className="skeleton mt-3 h-4 w-3/4 rounded-sm" />
      <div className="skeleton mt-2 h-3 w-1/3 rounded-sm" />
    </div>
  );
}
