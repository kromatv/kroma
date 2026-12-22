import { useState } from 'react';
import { useTest, type VpnTestResult } from './api.gen';

/** Asks the server whether the traffic goes out through the tunnel. The last
 *  outcome is `shown` until `hide` is called. */
export function useSealCheck() {
  const { busy, error, run: test } = useTest();
  const [result, setResult] = useState<VpnTestResult | undefined>();
  const [shown, setShown] = useState(false);
  const run = async () => {
    setResult(undefined);
    setShown(true);
    setResult(await test());
  };
  return { busy, error, result, shown, run, hide: () => setShown(false) };
}
