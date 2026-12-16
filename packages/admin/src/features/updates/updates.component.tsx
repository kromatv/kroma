import { apiErrorBody } from '@kromatv/client';
import type { UpdateOperation, UpdateStatus, UpdateTarget } from '@kromatv/client/admin';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Callout, Dialog, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { CapGate } from '#admin/shared/page/cap-gate.component';
import { type RestartProps, UpdatesHeader } from '#admin/features/updates/updates-header.component';
import { UpdateHero } from '#admin/features/updates/updates-hero.component';
import { UpdateProgress } from '#admin/features/updates/updates-progress.component';
import { ChannelSettings, InstallMethod } from '#admin/features/updates/updates-settings.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const POLL_MS = 3000;
const SETTLED: ReadonlySet<UpdateOperation['phase']> = new Set(['complete', 'failed', 'deferred']);

type Operation = UpdateOperation | null | undefined;
type Act = (fn: () => Promise<unknown>) => void;

function updateIsActive(operation: Operation) {
  return !!operation && !SETTLED.has(operation.phase);
}

function mainProgress(data: UpdateStatus) {
  const { operation } = data;
  if (!operation) {
    return null;
  }
  const finished = operation.phase === 'complete' && !data.available;
  return updateIsActive(operation) || finished ? operation : null;
}

function latestTarget(data: UpdateStatus): UpdateTarget | null {
  const { latest } = data;
  return latest?.build
    ? { channel: data.channel, version: latest.version, build: latest.build }
    : null;
}

function useUpdates() {
  const t = useT();
  const { client } = useAdminHost();
  const poll = usePoll(['admin', 'updates'], () => client.admin.updates(), POLL_MS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await poll.reload();
    } catch (error_) {
      setError(apiErrorBody(error_).error ?? t('admin.updatesActionFailed'));
    } finally {
      setBusy(false);
    }
  };
  const act: Act = (fn) => void run(fn);
  return { client, data: poll.data, failed: poll.failed, busy, error, act };
}

function LoadFailed({ active }: Readonly<{ active: boolean }>) {
  const t = useT();
  return (
    <Box mt={20}>
      <Callout.Root tone="accent" icon="wifi-off">
        <Callout.Title>
          {t(active ? 'admin.updatesReconnecting' : 'admin.updatesLoadFailed')}
        </Callout.Title>
        <Callout.Detail>
          {t(active ? 'admin.updatesReconnectingHint' : 'admin.updatesLoadFailedHint')}
        </Callout.Detail>
      </Callout.Root>
    </Box>
  );
}

function Notices({
  error,
  failed,
  active,
  loading,
}: Readonly<{ error: string | null; failed: boolean; active: boolean; loading: boolean }>) {
  return (
    <>
      {loading ? <EmptyNote icon="refresh" title="admin.updatesLoading" /> : null}
      {error ? (
        <Box mt={20} accessibilityRole="alert">
          <Text color="danger">{error}</Text>
        </Box>
      ) : null}
      {failed ? <LoadFailed active={active} /> : null}
    </>
  );
}

function UpdateFailure({ operation }: Readonly<{ operation: Operation }>) {
  const t = useT();
  if (operation?.phase !== 'failed') {
    return null;
  }
  return (
    <Box mt={16}>
      <Callout.Root tone="accent" icon="alert-triangle">
        <Callout.Title>{t('admin.updateFailed')}</Callout.Title>
        <Callout.Detail>{operation.message ?? t('admin.updatesActionFailed')}</Callout.Detail>
      </Callout.Root>
    </Box>
  );
}

function useSettingChanges(act: Act) {
  const { client } = useAdminHost();
  return {
    onChannel: (channel: UpdateStatus['channel']) =>
      act(async () => {
        await client.admin.updateSettings({ updateChannel: channel });
        await client.admin.checkUpdates();
      }),
    onAuto: (auto: boolean) => act(() => client.admin.updateSettings({ autoUpdate: auto })),
    onAutoInstall: (enabled: boolean) =>
      act(() => client.admin.updateSettings({ autoInstallUpdates: enabled })),
  };
}

function InstallNotice({ target }: Readonly<{ target: UpdateTarget }>) {
  const t = useT();
  return (
    <>
      <Text>
        {t('admin.updatesConfirmHint', { version: target.version, build: String(target.build) })}
      </Text>
      <Text variant="meta" color="textDim" mt={12}>
        {t('admin.updatesBackupHint')}
      </Text>
    </>
  );
}

function InstallConfirm({
  target,
  busy,
  act,
  onDone,
}: Readonly<{ target: UpdateTarget; busy: boolean; act: Act; onDone: () => void }>) {
  const t = useT();
  const { client } = useAdminHost();
  const install = async () => {
    await client.admin.installUpdate(target);
    onDone();
  };
  return (
    <Dialog.Root
      open
      title={t('admin.updatesConfirmTitle')}
      width="md"
      onClose={() => !busy && onDone()}
    >
      <InstallNotice target={target} />
      <Dialog.Actions
        cancelLabel={t('common.cancel')}
        confirmLabel={t('admin.updatesInstall')}
        busy={busy}
        onCancel={onDone}
        onConfirm={() => act(install)}
      />
    </Dialog.Root>
  );
}

function Status({ data, busy, act }: Readonly<{ data: UpdateStatus; busy: boolean; act: Act }>) {
  const [confirm, setConfirm] = useState<UpdateTarget | null>(null);
  const changes = useSettingChanges(act);
  const held = busy || updateIsActive(data.operation);
  const progress = mainProgress(data);
  return (
    <>
      {progress ? (
        <UpdateProgress operation={progress} />
      ) : (
        <UpdateHero data={data} busy={held} onInstall={() => setConfirm(latestTarget(data))} />
      )}
      <UpdateFailure operation={data.operation} />
      <ChannelSettings
        {...changes}
        data={data}
        disabled={held}
        autoInstallDisabled={busy || !data.installer?.ready}
      />
      <InstallMethod data={data} />
      {confirm ? (
        <InstallConfirm target={confirm} busy={busy} act={act} onDone={() => setConfirm(null)} />
      ) : null}
    </>
  );
}

function Updates(restart: Readonly<RestartProps>) {
  const { client, data, failed, busy, error, act } = useUpdates();
  const active = updateIsActive(data?.operation);
  return (
    <>
      <UpdatesHeader
        {...restart}
        busy={busy}
        active={active}
        restartable={!!data?.restartable}
        onCheck={() => act(() => client.admin.checkUpdates())}
      />
      <Notices error={error} failed={failed} active={active} loading={!data && !failed} />
      {data ? <Status data={data} busy={busy} act={act} /> : null}
    </>
  );
}

/** Server updates: the build it runs against the newest one its channel offers,
 *  an update on its way, the channel and automatic settings, how the host
 *  installs one, and a restart for a server that can start itself again. */
export function UpdatesScreen({
  restartAsked,
  onRestartClosed,
  onRestarted,
}: Readonly<RestartProps>) {
  return (
    <CapGate cap="settings.manage">
      <Updates
        restartAsked={restartAsked}
        onRestartClosed={onRestartClosed}
        onRestarted={onRestarted}
      />
    </CapGate>
  );
}
