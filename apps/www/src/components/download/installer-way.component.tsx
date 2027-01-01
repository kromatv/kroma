import type { ReactNode } from 'react';
import { CodeBlock } from '#site/components/download/code-block.component';
import { Disclosure } from '#site/components/download/disclosure.component';
import { Rich } from '#site/components/rich.component';
import { m } from '#site/paraglide/messages';

/** The command that puts KROMA on a television, with the files it installs for who uses another tool. */
export function InstallerWay({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <CodeBlock code="npx @kromatv/installer" label={m.download_docker_terminal()} />
      <p className="text-sm leading-relaxed text-muted">
        <Rich to="https://nodejs.org/">{m.download_tv_installer_body()}</Rich>
      </p>
      <Disclosure label={m.download_tv_installer_files()}>
        <div className="space-y-3">{children}</div>
      </Disclosure>
    </>
  );
}
