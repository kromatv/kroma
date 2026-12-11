import { useEffect, useState } from 'react';

const SEARCH_MS = 350;

/** What the search box holds as typed, and the trimmed text a query uses once
 *  the typing has paused. */
export function useSearchText() {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  return { typed, setTyped, q };
}
