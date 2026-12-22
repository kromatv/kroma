import { CopyButton } from '#site/components/download/copy-button.component';

export interface CodeBlockProps {
  code: string;
  label?: string;
}

/** Comment lines (`# …`) are dimmed at render time only; `code` is untouched. */
export function CodeBlock({ code, label = 'bash' }: Readonly<CodeBlockProps>) {
  const lines = code.split('\n');
  return (
    <div className="overflow-hidden rounded-xl bg-bg ring-1 ring-border">
      <div className="flex items-center justify-between gap-3 px-4 pt-2.5">
        <span className="text-sm text-muted">{label}</span>
        <CopyButton value={code} />
      </div>
      <div className="overflow-x-auto">
        <pre className="px-4 pb-4 pt-2 text-[0.85rem] leading-relaxed">
          <code className="font-mono">
            {lines.map((line, i) => {
              const isComment = line.trimStart().startsWith('#');
              return (
                // oxlint-disable-next-line react/no-array-index-key -- static, order-stable code lines
                <span key={i} className={isComment ? 'text-dim' : 'text-text'}>
                  {line}
                  {i < lines.length - 1 ? '\n' : ''}
                </span>
              );
            })}
          </code>
        </pre>
      </div>
    </div>
  );
}
