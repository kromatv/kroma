import type { CodeWord } from '#site/lib/code-words';

export interface CodeLineProps {
  words: readonly CodeWord[];
  /** What is not typed yet. It takes its room and is not seen. */
  ahead?: string;
  /** Whether a command starts here. */
  prompted?: boolean;
  /** Whether the next character goes here. */
  writing?: boolean;
}

/** One line of code in its colours. */
export function CodeLine({
  words,
  ahead = '',
  prompted = false,
  writing = false,
}: Readonly<CodeLineProps>) {
  return (
    <span className={prompted ? 'code-line code-line-prompted' : 'code-line'}>
      {words.map(({ text, kind }, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- the words of a line keep their order
        <span key={index} className={`code-${kind}`}>
          {text}
        </span>
      ))}
      {writing ? <span className="code-caret" aria-hidden="true" /> : null}
      {ahead ? <span className="opacity-0">{ahead}</span> : null}
      {'\n'}
    </span>
  );
}
