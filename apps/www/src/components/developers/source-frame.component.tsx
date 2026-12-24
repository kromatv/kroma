import { type ReactNode, useId } from 'react';
import { TabList } from '#site/components/developers/tab-list.component';
import { CopyButton } from '#site/components/download/copy-button.component';
import type { Source } from '#site/lib/developers/scenes';
import { m } from '#site/paraglide/messages';

export interface SourceFrameProps {
  sources: readonly Source[];
  /** Which of the sources is open. */
  at: number;
  onOpen: (at: number) => void;
  /** The lines of the open source. */
  children: ReactNode;
  /** Under the code. */
  status?: ReactNode;
}

/** The window around source code: its files by name, a button that copies, and the lines. */
export function SourceFrame({ sources, at, onOpen, children, status }: Readonly<SourceFrameProps>) {
  const panel = useId();
  return (
    <div className="code-window dev-source">
      <div className="code-window-bar" dir="ltr">
        <TabList
          label={m.dev_files()}
          choices={sources.map(({ path }, index) => ({ id: String(index), label: path }))}
          value={String(at)}
          onChange={(id) => onOpen(Number(id))}
          controls={panel}
        />
        <CopyButton value={sources[at]?.code ?? ''} className="code-window-copy" />
      </div>
      <pre
        id={panel}
        role="tabpanel"
        aria-label={sources[at]?.path}
        dir="ltr"
        tabIndex={0}
        className="code-window-text dev-source-text"
      >
        <code>{children}</code>
      </pre>
      {status}
    </div>
  );
}
