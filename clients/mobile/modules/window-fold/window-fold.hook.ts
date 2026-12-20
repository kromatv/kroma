import { type NativeModule, requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { z } from 'zod';

const Band = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() });
const Change = z.object({ fold: Band.nullish() });

/** The band a partly folded screen loses to its hinge, in window points,
 *  margins included. */
export type FoldBand = z.infer<typeof Band>;

type FoldEvents = { onChange: (event: unknown) => void };

declare class WindowFoldNativeModule extends NativeModule<FoldEvents> {
  current(): unknown;
}

const native = requireOptionalNativeModule<WindowFoldNativeModule>('WindowFold');

function bandOf(value: unknown): FoldBand | null {
  return Band.safeParse(value).data ?? null;
}

function changeOf(event: unknown): FoldBand | null {
  return Change.safeParse(event).data?.fold ?? null;
}

/** Where the window folds while the screen is partly open, and null while it
 *  is closed or flat, or on a phone that does not fold. */
export function useWindowFold(): FoldBand | null {
  const [fold, setFold] = useState(() => bandOf(native?.current()));
  useEffect(() => {
    if (!native) {
      return undefined;
    }
    const subscription = native.addListener('onChange', (event) => setFold(changeOf(event)));
    return () => subscription.remove();
  }, []);
  return fold;
}
