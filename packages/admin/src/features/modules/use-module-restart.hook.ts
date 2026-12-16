import { useState } from 'react';
import { message } from '#admin/shared/module-api/module-api';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

export interface ModuleRestart {
  busy: boolean;
  done: boolean;
  error: string | null;
  restart: () => Promise<void>;
}

/** Stop a module and start it again: `done` once the last attempt brought it
 * back up, `error` with the server's own failure text. `onDone` fires after
 * every attempt, so the caller can re-read the module's running state. */
export function useModuleRestart(id: string, onDone?: () => void): ModuleRestart {
  const moduleApi = useModuleApi();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const restart = async () => {
    setBusy(true);
    setDone(false);
    setError(null);
    try {
      const res = await moduleApi.restartModule(id);
      setDone(res.running);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      onDone?.();
    }
  };
  return { busy, done, error, restart };
}
