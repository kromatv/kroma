import type { ReactNode } from 'react';

export interface PlusColumn {
  id: string;
  title: string;
  body: string;
  /** What stands over the title. */
  mark?: ReactNode;
}

/** A few short texts side by side, each under its own line. */
export function PlusColumns({ columns }: Readonly<{ columns: readonly PlusColumn[] }>) {
  return (
    <ul className="mt-14 grid gap-9 md:auto-cols-fr md:grid-flow-col md:gap-10">
      {columns.map(({ id, title, body, mark }) => (
        <li key={id} className="plus-reveal border-t border-white/15 pt-6">
          {mark}
          <h3 className="text-balance font-display text-2xl font-bold leading-tight">{title}</h3>
          <p className="mt-3 max-w-lg text-pretty leading-relaxed text-muted">{body}</p>
        </li>
      ))}
    </ul>
  );
}
