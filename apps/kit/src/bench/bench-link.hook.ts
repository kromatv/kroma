import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { type BenchLink, benchLink } from './link';

/** The bench the app was opened for, `undefined` until the system has said. */
export function useBenchLink(): BenchLink | null | undefined {
  const [link, setLink] = useState<BenchLink | null>();
  useEffect(() => {
    void Linking.getInitialURL().then((url) => setLink(benchLink(url)));
  }, []);
  return link;
}
