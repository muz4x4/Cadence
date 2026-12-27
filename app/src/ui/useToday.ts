import { useEffect, useState } from 'react';
import { today } from '../domain/dates';

/** Today's date, checked again whenever she comes back to the app. */
export function useToday() {
  const [date, setDate] = useState(() => today());
  useEffect(() => {
    const check = () => setDate(today());
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);
  return date;
}
