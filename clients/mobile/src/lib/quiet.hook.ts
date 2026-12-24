import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { onceQuiet } from './quiet';

/** Whether the page the app opened on is drawn, as {@link onceQuiet} tells: true
 *  from then on. */
export function useQuiet(): boolean {
  const queries = useQueryClient();
  const [quiet, setQuiet] = useState(false);

  useEffect(() => {
    void onceQuiet(queries).then(() => setQuiet(true));
  }, [queries]);

  return quiet;
}
