import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import type { CSSProperties, ReactNode } from 'react';
import { CodeLine } from '#site/components/terminal/code-line.component';
import { CodeWindow } from '#site/components/terminal/code-window.component';
import { codeWords, promptedLines, typedWords } from '#site/lib/code-words';
import { useTyped } from '#site/lib/use-typed.hook';

const GLOW: CSSProperties & Record<'--glow', string> = {
  '--glow': `linear-gradient(100deg, ${WHEEL_COLORS.join(', ')})`,
};

export interface TypedCommandProps {
  title: string;
  code: string;
  /** What is true once the command has run. */
  outcome: ReactNode;
}

/** A command that writes itself when it comes in sight, and what comes of it. */
export function TypedCommand({ title, code, outcome }: Readonly<TypedCommandProps>) {
  const { target, typed, isWritten } = useTyped<HTMLDivElement>(code.length);
  const lines = typedWords(codeWords(code, 'shell'), typed);
  const prompted = promptedLines(code);
  const writing = lines.findIndex(({ ahead }) => ahead !== '');
  return (
    <div ref={target} className="code-stage" style={GLOW}>
      <CodeWindow
        title={title}
        code={code}
        prompts
        status={
          <p className={isWritten ? 'code-outcome code-outcome-true' : 'code-outcome'}>
            <span>{outcome}</span>
          </p>
        }
      >
        {lines.map(({ shown, ahead }, index) => (
          <CodeLine
            // oxlint-disable-next-line react/no-array-index-key -- lines of code keep their order
            key={index}
            words={shown}
            ahead={ahead}
            prompted={prompted[index]}
            writing={index === writing}
          />
        ))}
      </CodeWindow>
    </div>
  );
}
