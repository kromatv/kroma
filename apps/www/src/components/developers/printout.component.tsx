import { CodeLine } from '#site/components/terminal/code-line.component';
import { CodeWindow } from '#site/components/terminal/code-window.component';
import { codeWords, type WordKind } from '#site/lib/code-words';
import type { Printed } from '#site/lib/developers/outputs';

export interface PrintoutProps {
  title: string;
  command: string;
  lines: readonly Printed[];
}

const KIND: Record<NonNullable<Printed['tone']>, WordKind> = {
  good: 'value',
  bad: 'number',
  quiet: 'comment',
};

/** A command and what it prints. */
export function Printout({ title, command, lines }: Readonly<PrintoutProps>) {
  return (
    <div className="dev-printout">
      <CodeWindow title={title} code={command} prompts>
        {codeWords(command, 'shell').map((words, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- lines of code keep their order
          <CodeLine key={index} words={words} prompted />
        ))}
        {lines.map(({ text, tone }, index) => (
          <CodeLine
            // oxlint-disable-next-line react/no-array-index-key -- lines of output keep their order
            key={`out-${index}`}
            words={[{ text, kind: tone ? KIND[tone] : 'plain' }]}
          />
        ))}
      </CodeWindow>
    </div>
  );
}
