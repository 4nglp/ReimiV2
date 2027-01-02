import useSequel from './useSequel';

/** From an anime that is watched on to the one after it */
export default function NextSeason({
  next: { sequel, name, busy, open },
}: {
  next: ReturnType<typeof useSequel>;
}) {
  if (!sequel) return null;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => open()}
      title={sequel.english || sequel.romaji}
      className="btn btn-primary"
    >
      {busy ? `Opening ${name}` : `Continue with ${name}`}
    </button>
  );
}
