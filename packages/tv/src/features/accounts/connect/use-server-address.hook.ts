import { useState } from 'react';

function hostAndPort(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** The address being typed. A server found on the network meanwhile fills it in
 * while it is still empty. */
export function useServerAddress(discovered: readonly string[]) {
  const [value, setValue] = useState('');
  const [seen, setSeen] = useState(discovered);
  if (seen !== discovered) {
    setSeen(discovered);
    const found = discovered.at(-1);
    if (found && !value) {
      setValue(hostAndPort(found));
    }
  }
  return { value, setValue };
}
