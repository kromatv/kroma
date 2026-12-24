import { type ReactNode, useState } from 'react';
import { SourceFrame } from '#site/components/developers/source-frame.component';
import { CodeLine } from '#site/components/terminal/code-line.component';
import type { Source } from '#site/lib/developers/scenes';

export interface SourceWindowProps {
  sources: readonly Source[];
  /** Changes each time the marked lines run, which lights them again. */
  ran?: number;
  /** Under the code. */
  status?: ReactNode;
}

function Lines({ source, ran }: Readonly<{ source: Source; ran: number }>) {
  const text = source.code.split('\n');
  const isMarked = (index: number) => source.marks?.some((mark) => text[index]?.includes(mark));
  return source.lines.map((words, index) => (
    <span
      // oxlint-disable-next-line react/no-array-index-key -- lines of code keep their order
      key={`${index}-${isMarked(index) ? ran : 0}`}
      className={isMarked(index) && ran > 0 ? 'code-ran' : undefined}
    >
      <CodeLine words={words} />
    </span>
  ));
}

/** The window source code is read in: one file, or several under their names. */
export function SourceWindow({ sources, ran = 0, status }: Readonly<SourceWindowProps>) {
  const [chosen, setChosen] = useState(0);
  const at = Math.min(chosen, sources.length - 1);
  const source = sources[at];
  if (!source) {
    return null;
  }
  return (
    <SourceFrame sources={sources} at={at} onOpen={setChosen} status={status}>
      <Lines source={source} ran={ran} />
    </SourceFrame>
  );
}
