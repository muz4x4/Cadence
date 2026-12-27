import { useState } from 'react';
import { signIn } from '../../sync/services';

/** Goes to Google's sign-in page, or says why it couldn't. */
export function useSignIn() {
  const [problem, setProblem] = useState<string | null>(null);
  const begin = async () => {
    const isLeaving = await signIn.begin();
    setProblem(isLeaving ? null : 'Google can’t be reached. Check that you’re online, then try again.');
  };
  return { begin, problem };
}
