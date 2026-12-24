import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AddEngineDialog, type AddEngineOptions } from './add-engine-dialog.component';

interface Ask extends AddEngineOptions {
  id: number;
  resolve: (added: boolean) => void;
}

type AddEngine = (options: Readonly<AddEngineOptions>) => Promise<boolean>;
const AddEngineContext = createContext<AddEngine>(() => Promise.resolve(false));

/** Request a form from this admin root; fail closed without a host. */
export function useAddEngine(): AddEngine {
  return useContext(AddEngineContext);
}

function useAskQueue() {
  const [queue, setQueue] = useState<Ask[]>([]);
  const nextId = useRef(1);
  const pending = useRef(new Set<Ask['resolve']>());
  const addEngine = useCallback<AddEngine>(
    (options) =>
      new Promise((resolve) => {
        pending.current.add(resolve);
        const ask = { id: nextId.current++, ...options, resolve };
        setQueue((waiting) => [...waiting, ask]);
      }),
    [],
  );
  useEffect(() => {
    const requests = pending.current;
    return () => {
      for (const resolve of requests) {
        resolve(false);
      }
      requests.clear();
    };
  }, []);
  const settle = ({ resolve }: Ask, { added }: { added: boolean }) => {
    pending.current.delete(resolve);
    resolve(added);
    setQueue((waiting) => waiting.slice(1));
  };
  return { current: queue[0], addEngine, settle };
}

/** Wrap the admin root whose engine-add requests this host draws, one at a time. */
export function AddEngineHost({ children }: Readonly<{ children?: ReactNode }>) {
  const { current, addEngine, settle } = useAskQueue();
  return (
    <AddEngineContext.Provider value={addEngine}>
      {children}
      {current ? (
        <AddEngineDialog
          key={current.id}
          ask={current}
          onAdded={() => settle(current, { added: true })}
          onCancel={() => settle(current, { added: false })}
        />
      ) : null}
    </AddEngineContext.Provider>
  );
}
