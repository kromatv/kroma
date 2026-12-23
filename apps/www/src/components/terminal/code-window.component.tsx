import { IconFileText, IconTerminal2 } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { CopyButton } from '#site/components/download/copy-button.component';

export interface CodeWindowProps {
  title: string;
  /** What the button copies. */
  code: string;
  /** Whether its lines are commands, which start with a prompt. */
  prompts?: boolean;
  /** Under the code. */
  status?: ReactNode;
  children: ReactNode;
}

/** The window a command or a file is shown in. It is dark on a light page too. */
export function CodeWindow({
  title,
  code,
  prompts = false,
  status,
  children,
}: Readonly<CodeWindowProps>) {
  const Icon = prompts ? IconTerminal2 : IconFileText;
  return (
    <div className="code-window">
      <div className="code-window-bar">
        <Icon size={18} stroke={1.75} aria-hidden className="shrink-0" />
        <p className="truncate">{title}</p>
        <CopyButton value={code} className="code-window-copy" />
      </div>
      <pre dir="ltr" className={prompts ? 'code-window-text code-prompts' : 'code-window-text'}>
        <code>{children}</code>
      </pre>
      {status}
    </div>
  );
}
