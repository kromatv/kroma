import { useState } from 'react';
import { message, UninstallConflictError } from '#admin/shared/module-api/module-api';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

interface UninstallEnd {
  refreshAll: () => Promise<unknown>;
  done: () => void;
}

function useUninstallQuestion() {
  const [asking, setAsking] = useState(false);
  const [dependents, setDependents] = useState<string[] | null>(null);
  const cancel = () => {
    setAsking(false);
    setDependents(null);
  };
  return { asking, dependents, setDependents, ask: () => setAsking(true), cancel };
}

/** The uninstall a module's page asks about first: `ask` opens the question,
 *  `confirm` answers it. While enabled modules depend on this one the server
 *  refuses and names them in `dependents`, and the next `confirm` removes it
 *  anyway. Once it is gone, `refreshAll` then `done` run. */
export function useModuleUninstall(id: string, { refreshAll, done }: UninstallEnd) {
  const moduleApi = useModuleApi();
  const { setDependents, ...question } = useUninstallQuestion();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refused = (e: unknown) => {
    if (e instanceof UninstallConflictError) {
      setDependents(e.dependents);
      return;
    }
    setError(message(e));
    question.cancel();
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await moduleApi.uninstallModule(id, question.dependents !== null);
      await refreshAll();
      done();
    } catch (e) {
      refused(e);
    } finally {
      setBusy(false);
    }
  };

  return { ...question, busy, error, confirm };
}
