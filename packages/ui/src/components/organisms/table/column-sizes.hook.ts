import { useCallback, useMemo, useState } from 'react';
import {
  browserStorage,
  type ResizableStorage,
  readLayout,
  writeLayout,
} from '#ui/components/organisms/resizable/resizable-store';

interface SizesOptions {
  shown: readonly number[];
  resizable: boolean;
  autoSaveId: string | undefined;
  storage: ResizableStorage | null | undefined;
}

interface Kept {
  arrangement: string;
  sizes: readonly number[] | null;
}

interface ColumnSizes {
  sizes: readonly number[] | null;
  keep: (sizes: readonly number[]) => void;
  save: (sizes: readonly number[]) => void;
  reset: () => void;
}

const NONE: readonly number[] = [];

function useColumnSizes({ shown, resizable, autoSaveId, storage }: SizesOptions): ColumnSizes {
  const arrangement = shown.join(',');
  const store = useMemo(() => (storage === undefined ? browserStorage() : storage), [storage]);

  const restored = useMemo(() => {
    if (!resizable) {
      return null;
    }
    const saved = readLayout(store, autoSaveId, arrangement);
    return saved?.length === shown.length ? saved : null;
  }, [resizable, store, autoSaveId, arrangement, shown.length]);
  const [kept, setKept] = useState<Kept | null>(null);
  const sizes = kept?.arrangement === arrangement ? kept.sizes : restored;

  const keep = useCallback(
    (next: readonly number[]) => setKept({ arrangement, sizes: next }),
    [arrangement],
  );
  const save = useCallback(
    (next: readonly number[]) => writeLayout(store, autoSaveId, arrangement, next),
    [store, autoSaveId, arrangement],
  );
  const reset = useCallback(() => {
    setKept({ arrangement, sizes: null });
    save(NONE);
  }, [arrangement, save]);

  return { sizes, keep, save, reset };
}

export type { ColumnSizes };
export { useColumnSizes };
