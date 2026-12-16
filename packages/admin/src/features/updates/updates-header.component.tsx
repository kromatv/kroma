import { useT } from '@kromatv/ui';
import { Button, PageHeader } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ServerRestartDialog } from '#admin/features/updates/server-restart-dialog.component';

/** How a link to the updates page can ask for a restart, and what the shell
 *  does once the server is back. */
export interface RestartProps {
  restartAsked?: boolean;
  onRestartClosed?: () => void;
  onRestarted?: () => void;
}

interface RestartActionProps {
  offered: boolean;
  asked: boolean;
  disabled: boolean;
  onClosed?: () => void;
  onRestarted?: () => void;
}

function useRestartOpen(onClosed?: () => void) {
  const [pressed, setPressed] = useState(false);
  const close = () => {
    setPressed(false);
    onClosed?.();
  };
  return { pressed, open: () => setPressed(true), close };
}

function RestartAction({
  offered,
  asked,
  disabled,
  onClosed,
  onRestarted,
}: Readonly<RestartActionProps>) {
  const t = useT();
  const restart = useRestartOpen(onClosed);
  return (
    <>
      {offered ? (
        <Button
          variant="outline"
          size="sm"
          icon="power"
          label={t('admin.serverRestart')}
          disabled={disabled}
          onPress={restart.open}
        />
      ) : null}
      {restart.pressed || (asked && offered) ? (
        <ServerRestartDialog onClose={restart.close} onRestarted={onRestarted ?? restart.close} />
      ) : null}
    </>
  );
}

interface HeaderProps extends RestartProps {
  busy: boolean;
  active: boolean;
  restartable: boolean;
  onCheck: () => void;
}

/** The page's title, and its check and restart actions. */
export function UpdatesHeader(header: Readonly<HeaderProps>) {
  const t = useT();
  const { busy, active } = header;
  return (
    <PageHeader.Root>
      <PageHeader.Title>{t('admin.updatesTitle')}</PageHeader.Title>
      <PageHeader.Subtitle>{t('admin.updatesSubtitle')}</PageHeader.Subtitle>
      <PageHeader.Actions>
        <Button
          variant="outline"
          size="sm"
          icon="refresh"
          label={t('admin.updatesCheck')}
          loading={busy}
          disabled={busy || active}
          onPress={header.onCheck}
        />
        <RestartAction
          offered={header.restartable && !active}
          asked={header.restartAsked ?? false}
          disabled={busy}
          onClosed={header.onRestartClosed}
          onRestarted={header.onRestarted}
        />
      </PageHeader.Actions>
    </PageHeader.Root>
  );
}
