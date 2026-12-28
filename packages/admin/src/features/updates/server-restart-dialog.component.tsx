import { apiErrorText } from '@kromatv/client';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Callout, Dialog, Row, Spinner, Text } from '@kromatv/ui/kit';
import { useEffect, useEffectEvent, useState } from 'react';
import { waitForRestart } from '#admin/features/updates/wait-for-restart';

const SLOW_MS = 120_000;

interface Stopped {
  bootId: string | undefined;
}

function useBackAgain(stopped: Stopped | null, onRestarted: () => void) {
  const { client } = useAdminHost();
  const [slow, setSlow] = useState(false);
  const restarted = useEffectEvent(onRestarted);
  useEffect(() => {
    if (!stopped) {
      return undefined;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const readBootId = () => client.media.health({ signal }).then((health) => health.bootId);
    waitForRestart(readBootId, stopped.bootId, { signal }).then(restarted, () => undefined);
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [stopped, client]);
  return slow;
}

function useRestart() {
  const t = useT();
  const { client } = useAdminHost();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stopped, setStopped] = useState<Stopped | null>(null);
  const restart = async () => {
    setBusy(true);
    setError(null);
    try {
      const { bootId } = await client.media.health();
      await client.admin.restartServer();
      setStopped({ bootId });
    } catch (error_) {
      setError(apiErrorText(error_, t('admin.serverRestartFailed')));
      setBusy(false);
    }
  };
  return { busy, error, stopped, restart };
}

function Waiting({ slow, onClose }: Readonly<{ slow: boolean; onClose: () => void }>) {
  const t = useT();
  return (
    <Dialog.Root
      open
      title={t('admin.serverRestartWaiting')}
      width="md"
      onClose={slow ? onClose : undefined}
    >
      <Row gap={12} py={4}>
        <Spinner size={18} label={t('admin.serverRestartWaiting')} />
        <Text color="textDim">{t('admin.serverRestartWaitingHint')}</Text>
      </Row>
      {slow ? (
        <Box mt={16}>
          <Callout.Root tone="accent" icon="alert-triangle">
            <Callout.Detail>{t('admin.serverRestartSlow')}</Callout.Detail>
          </Callout.Root>
        </Box>
      ) : null}
    </Dialog.Root>
  );
}

function Confirm({
  busy,
  error,
  onClose,
  onConfirm,
}: Readonly<{ busy: boolean; error: string | null; onClose: () => void; onConfirm: () => void }>) {
  const t = useT();
  return (
    <Dialog.Root
      open
      title={t('admin.serverRestartConfirmTitle')}
      width="md"
      onClose={() => !busy && onClose()}
    >
      <Text>{t('admin.serverRestartConfirmHint')}</Text>
      {error ? (
        <Box mt={12} accessibilityRole="alert">
          <Text color="danger">{error}</Text>
        </Box>
      ) : null}
      <Dialog.Actions
        cancelLabel={t('common.cancel')}
        confirmLabel={t('admin.serverRestart')}
        busy={busy}
        onCancel={onClose}
        onConfirm={onConfirm}
      />
    </Dialog.Root>
  );
}

/** Asks before restarting the server, then waits for it to answer as a new
 *  process and calls `onRestarted`. Nothing closes it while it waits, until
 *  the wait is longer than a restart takes. */
export function ServerRestartDialog({
  onClose,
  onRestarted,
}: Readonly<{ onClose: () => void; onRestarted: () => void }>) {
  const { busy, error, stopped, restart } = useRestart();
  const slow = useBackAgain(stopped, onRestarted);
  if (stopped) {
    return <Waiting slow={slow} onClose={onClose} />;
  }
  return <Confirm busy={busy} error={error} onClose={onClose} onConfirm={() => void restart()} />;
}
