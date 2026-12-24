import { CodeLine } from '#site/components/terminal/code-line.component';
import type { Source } from '#site/lib/developers/scenes';
import { type Note, notedLines, revealLine } from '#site/lib/developers/walk';

export interface NotedLinesProps {
  source: Source;
  /** Which file this is, as the notes count them. */
  file: number;
  notes: readonly Note[];
  /** The note whose lines are lit. */
  lit?: number;
}

const reveal = (line: HTMLSpanElement | null) => {
  const within = line?.closest('pre');
  if (line && within) {
    revealLine(line, within);
  }
};

/** The lines of a file, those a note speaks of under its number. */
export function NotedLines({ source, file, notes, lit }: Readonly<NotedLinesProps>) {
  const noted = notedLines(source.code, notes, file);
  return source.lines.map((words, index) => {
    const { note, isFirst } = noted[index] ?? { isFirst: false };
    const isLit = note !== undefined && note === lit;
    return (
      <span
        // oxlint-disable-next-line react/no-array-index-key -- lines of code keep their order
        key={index}
        ref={isLit && isFirst ? reveal : undefined}
        className={isLit ? 'dev-line dev-line-lit' : 'dev-line'}
      >
        {isFirst && note !== undefined && (
          <span className="dev-number" aria-hidden>
            {note + 1}
          </span>
        )}
        <CodeLine words={words} />
      </span>
    );
  });
}
