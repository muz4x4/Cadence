import { useEffect, useState } from 'react';

/**
 * Loads something when it first appears, and again each time `version` changes. Until the new result is
 * there the last one stays, so that the screen doesn't jump.
 */
export function useLoaded<T>(load: () => Promise<T>, version = 0): T | 'loading' | 'failed' {
  const [result, setResult] = useState<T | 'loading' | 'failed'>('loading');
  // biome-ignore lint/correctness/useExhaustiveDependencies: between versions it stays as it was
  useEffect(() => {
    let isGone = false;
    load().then(
      (value) => !isGone && setResult(value),
      () => !isGone && setResult('failed'),
    );
    return () => {
      isGone = true;
    };
  }, [version]);
  return result;
}
