import { useCallback, useState } from 'react';

/** A set of ids that are open, ticked or the like. It starts empty. */
export function useIdSet() {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());

  const add = useCallback((id: string) => setIds((now) => new Set(now).add(id)), []);
  const toggle = useCallback(
    (id: string) =>
      setIds((now) => {
        const next = new Set(now);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );
  return { ids, add, toggle };
}
