import { type ReactNode, useId, useState } from 'react';
import { TabList } from '#site/components/developers/tab-list.component';
import { CopyButton } from '#site/components/download/copy-button.component';
import { CodeLine } from '#site/components/terminal/code-line.component';
import type { Source } from '#site/lib/developers/scenes';
import { m } from '#site/paraglide/messages';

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

interface NamesProps {
  sources: readonly Source[];
  at: number;
  onOpen: (at: number) => void;
  controls: string;
}

function Names({ sources, at, onOpen, controls }: Readonly<NamesProps>) {
  if (sources.length < 2) {
    return (
      <code className="truncate font-mono text-[0.8125rem] font-medium">{sources[at]?.path}</code>
    );
  }
  return (
    <TabList
      label={m.dev_files()}
      choices={sources.map(({ path }, index) => ({ id: String(index), label: path }))}
      value={String(at)}
      onChange={(id) => onOpen(Number(id))}
      controls={controls}
    />
  );
}

/** The window source code is read in: one file, or several under their names. */
export function SourceWindow({ sources, ran = 0, status }: Readonly<SourceWindowProps>) {
  const [chosen, setChosen] = useState(0);
  const panel = useId();
  const at = Math.min(chosen, sources.length - 1);
  const source = sources[at];
  if (!source) {
    return null;
  }
  return (
    <div className="code-window dev-source">
      <div className="code-window-bar" dir="ltr">
        <Names sources={sources} at={at} onOpen={setChosen} controls={panel} />
        <CopyButton value={source.code} className="code-window-copy" />
      </div>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a long file scrolls by keyboard */}
      <pre id={panel} dir="ltr" tabIndex={0} className="code-window-text dev-source-text">
        <code>
          <Lines source={source} ran={ran} />
        </code>
      </pre>
      {status}
    </div>
  );
}
