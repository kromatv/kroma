import { CodeLine } from '#site/components/terminal/code-line.component';
import { CodeWindow } from '#site/components/terminal/code-window.component';
import { type CodeLanguage, codeWords, promptedLines } from '#site/lib/code-words';

export interface CodeBlockProps {
  code: string;
  label: string;
  /** Defaults to a command. */
  language?: CodeLanguage;
}

/** A command or a file to copy. */
export function CodeBlock({ code, label, language = 'shell' }: Readonly<CodeBlockProps>) {
  const isCommand = language === 'shell';
  const prompted = isCommand ? promptedLines(code) : [];
  return (
    <CodeWindow title={label} code={code} prompts={isCommand}>
      {codeWords(code, language).map((words, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- lines of code keep their order
        <CodeLine key={index} words={words} prompted={prompted[index]} />
      ))}
    </CodeWindow>
  );
}
