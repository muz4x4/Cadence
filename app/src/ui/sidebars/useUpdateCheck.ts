import { useCallback, useEffect, useState } from 'react';

const CHECK_EVERY_MS = 15 * 60_000;
const ANSWER_FOR_MS = 4_000;

/** The version that is on the site now, which may be newer than the one running here. */
async function fetchVersion(): Promise<string> {
  const response = await fetch('./version.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`The version could not be fetched: ${response.status}`);
  return (await response.json()).version;
}

/**
 * Looks for a newer version now, whenever the app comes back on the screen, and every so often after.
 * Those say nothing unless they find one. A check she asks for always gets an answer.
 */
export function useUpdateCheck() {
  const [siteVersion, setSiteVersion] = useState(__APP_VERSION__);
  const [answer, setAnswer] = useState<string | null>(null);

  useEffect(() => {
    const checkQuietly = () => {
      // Being offline is no reason to bother her.
      if (!document.hidden) fetchVersion().then(setSiteVersion, () => {});
    };
    checkQuietly();
    const timer = setInterval(checkQuietly, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', checkQuietly);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', checkQuietly);
    };
  }, []);

  useEffect(() => {
    if (!answer || answer === 'Checking…') return;
    const timer = setTimeout(() => setAnswer(null), ANSWER_FOR_MS);
    return () => clearTimeout(timer);
  }, [answer]);

  const check = useCallback(async () => {
    setAnswer('Checking…');
    try {
      setSiteVersion(await fetchVersion());
      setAnswer('Up to date ✓');
    } catch {
      setAnswer('Can’t check offline');
    }
  }, []);

  return { newVersion: siteVersion === __APP_VERSION__ ? null : siteVersion, answer, check };
}
