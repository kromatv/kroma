import { useCallback, useState } from 'react';

/** The titles the server is still making, before their bytes flow. */
export function usePreparingIds() {
  const [preparingIds, setPreparingIds] = useState<string[]>([]);
  const preparing = useCallback((id: string) => {
    setPreparingIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
  }, []);
  const prepared = useCallback((id: string) => {
    setPreparingIds((ids) => (ids.includes(id) ? ids.filter((held) => held !== id) : ids));
  }, []);
  return { preparingIds, preparing, prepared };
}
