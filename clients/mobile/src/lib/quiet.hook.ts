import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { onceQuiet } from './quiet';

interface OpenedPage {
  /** Whether the page may ask for what it shows. It is waited for from then on. */
  isOpen?: boolean;
}

/** Whether the page the app opened on is drawn, as {@link onceQuiet} tells: true
 *  from then on. */
export function useQuiet({ isOpen = true }: OpenedPage = {}): boolean {
  const queries = useQueryClient();
  const [quiet, setQuiet] = useState(false);

  useEffect(() => {
    if (isOpen) {
      void onceQuiet(queries).then(() => setQuiet(true));
    }
  }, [queries, isOpen]);

  return quiet;
}
