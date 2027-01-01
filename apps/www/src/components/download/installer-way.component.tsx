import type { ReactNode } from 'react';
import { InstalledFile } from '#site/components/download/app-file.component';
import { CodeBlock } from '#site/components/download/code-block.component';
import { Disclosure } from '#site/components/download/disclosure.component';
import { useInstaller } from '#site/components/download/use-installer.hook';
import { Rich } from '#site/components/rich.component';
import type { TargetId } from '#site/lib/release-targets';
import { m } from '#site/paraglide/messages';

const BACK_TO_STABLE = 'npx @kromatv/installer update --source stable';

const BODY = 'text-sm leading-relaxed text-muted';

export interface InstallerWayProps {
  target: TargetId;
  children?: ReactNode;
}

/** The command that puts KROMA on a television, with the files it installs for who uses another tool. */
export function InstallerWay({ target, children }: Readonly<InstallerWayProps>) {
  const { channel, command } = useInstaller(target);
  return (
    <>
      <CodeBlock code={command} label={m.download_docker_terminal()} />
      {channel === 'canary' && (
        <p className={BODY}>
          <Rich>{m.download_tv_installer_canary({ command: BACK_TO_STABLE })}</Rich>
        </p>
      )}
      <p className={BODY}>
        <Rich to="https://nodejs.org/">{m.download_tv_installer_body()}</Rich>
      </p>
      <Disclosure label={m.download_tv_installer_files()}>
        <div className="space-y-3">
          <InstalledFile target={target} />
          {children}
        </div>
      </Disclosure>
    </>
  );
}
