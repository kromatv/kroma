import { useT } from '@kromatv/ui';
import { Button, Callout } from '@kromatv/ui/kit';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import type { ModuleRestart } from '#admin/features/modules/use-module-restart.hook';

function restartState(module: AdminModule, restart: ModuleRestart) {
  if (restart.error) {
    return { tone: 'danger', icon: 'alert-triangle', title: 'admin.modulesRestartFailed' } as const;
  }
  if (!module.running) {
    return { tone: 'danger', icon: 'alert-triangle', title: 'admin.modulesNotRunning' } as const;
  }
  if (restart.done) {
    return { tone: 'success', icon: 'circle-check', title: 'admin.modulesRestarted' } as const;
  }
  return { tone: 'neutral', icon: 'refresh', title: null } as const;
}

/** The module's state and the one action that answers it. Only for a module
 * that has code to run: a library module ships none. */
export function RestartCallout({
  module,
  restart,
}: Readonly<{ module: AdminModule; restart: ModuleRestart }>) {
  const t = useT();
  const state = restartState(module, restart);
  return (
    <Callout.Root tone={state.tone} icon={state.icon} size="sm">
      {state.title ? <Callout.Title>{t(state.title)}</Callout.Title> : null}
      <Callout.Detail>{restart.error ?? t('admin.modulesRestartHint')}</Callout.Detail>
      <Callout.Actions>
        <Button
          variant="outline"
          size="sm"
          label={restart.busy ? t('admin.modulesRestarting') : t('admin.modulesRestart')}
          loading={restart.busy}
          onPress={() => void restart.restart()}
        />
      </Callout.Actions>
    </Callout.Root>
  );
}
