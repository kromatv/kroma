import { useState } from 'react';
import { type DevtoolsSession, readSession, writeSession } from '../session';

/** How the panel is arranged, and what changes it for this tab and for a reload. */
export function useSession(): [DevtoolsSession, (fields: Partial<DevtoolsSession>) => void] {
  const [session, setSession] = useState<DevtoolsSession>(readSession);
  const patch = (fields: Partial<DevtoolsSession>) => {
    setSession((current) => ({ ...current, ...fields }));
    writeSession(fields);
  };
  return [session, patch];
}
