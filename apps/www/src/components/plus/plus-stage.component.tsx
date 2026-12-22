import type { ReactNode } from 'react';

/** The dark room the KROMA+ pages are shown in, whatever ground the reader chose. */
export function PlusStage({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div data-theme="dark" className="plus-stage relative overflow-x-clip bg-bg text-text">
      {children}
    </div>
  );
}
