import { useEffect, useRef, useState } from 'react';
import Cover from '../ui/Cover';
import { useStill } from '../../lib/stills';

type StillProps = {
  /** The episode's path, as in the player's address */
  path: string;
  src: string;
  title: string;
  className?: string;
};

/** The wide picture of an episode, looked up when it comes near the screen */
export default function Still({
  path,
  src,
  title,
  className = '',
}: StillProps) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const still = useStill(path, src, near);

  useEffect(() => {
    if (!still.pending || !box.current) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { rootMargin: '200px' },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [still.pending]);

  return (
    <span ref={box} className="block">
      {still.pending ? (
        <span className={`skeleton block rounded ${className}`} />
      ) : (
        <Cover src={still.src} title={title} className={className} />
      )}
    </span>
  );
}
