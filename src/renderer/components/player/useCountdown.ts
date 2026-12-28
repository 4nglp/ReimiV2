import { useEffect, useState } from 'react';

/** Seconds between the end of an episode and the next one */
const COUNTDOWN = 8;

/** How many are left once it has `ended`; then the next one starts */
export default function useCountdown(ended: boolean, onPlay: () => void) {
  const [left, setLeft] = useState(COUNTDOWN);
  useEffect(() => {
    if (!ended) {
      setLeft(COUNTDOWN);
      return undefined;
    }
    if (left === 0) {
      onPlay();
      return undefined;
    }
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [ended, left]);
  return left;
}
