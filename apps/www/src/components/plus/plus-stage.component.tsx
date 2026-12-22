import type { ReactNode } from 'react';

/** What a KROMA+ page is drawn in. Its route sets `staticData: { stage: true }` for the dark. */
export function PlusStage({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="relative overflow-x-clip">{children}</div>;
}
