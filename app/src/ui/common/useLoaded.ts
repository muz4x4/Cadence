import { useEffect, useState } from 'react';

/** Loads something once, when it first appears. */
export function useLoaded<T>(load: () => Promise<T>): T | 'loading' | 'failed' {
  const [result, setResult] = useState<T | 'loading' | 'failed'>('loading');
  // biome-ignore lint/correctness/useExhaustiveDependencies: it stays as it was when it was opened
  useEffect(() => {
    let isGone = false;
    load().then(
      (value) => !isGone && setResult(value),
      () => !isGone && setResult('failed'),
    );
    return () => {
      isGone = true;
    };
  }, []);
  return result;
}
