import { useEffect, useState } from 'react';

const listeners = new Set<(command: string) => void>();
let current = 'boot';

async function poll() {
  try {
    const next = (await (await fetch(`http://localhost:9191/page?${Date.now()}`)).text()).trim();
    if (next && next !== current) {
      current = next;
      for (const tell of listeners) tell(next);
    }
  } catch {}
  setTimeout(poll, 150);
}
void poll();

export function useLab(): string {
  const [command, setCommand] = useState(current);
  useEffect(() => {
    listeners.add(setCommand);
    return () => void listeners.delete(setCommand);
  }, []);
  return command;
}
