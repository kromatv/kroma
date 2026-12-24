import { Rich } from '#site/components/rich.component';

export interface CodeRow {
  code: string;
  says: string;
}

export interface CodeRowsProps {
  rows: readonly CodeRow[];
  /** In one column, for a list beside something else. */
  isNarrow?: boolean;
}

/** Words of code, each with what it means. */
export function CodeRows({ rows, isNarrow = false }: Readonly<CodeRowsProps>) {
  return (
    <dl className={isNarrow ? 'grid' : 'grid gap-x-20 sm:grid-cols-2'}>
      {rows.map(({ code, says }) => (
        <div key={code} className="border-t border-border py-4">
          <dt>
            <code dir="ltr" className="break-words font-mono text-[0.9375rem] font-semibold">
              {code}
            </code>
          </dt>
          <dd className="mt-1 text-pretty text-muted">
            <Rich>{says}</Rich>
          </dd>
        </div>
      ))}
    </dl>
  );
}
