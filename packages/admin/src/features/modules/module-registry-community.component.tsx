import type { StoreRegistry } from '@kromatv/client/modules';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Row, Surface, Switch, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { message } from '#admin/shared/module-api/module-api';
import { StatusLine } from '#admin/features/modules/module-registry-rows.component';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

interface CommunitySetting {
  moduleCommunityRegistry: boolean;
}

function useCommunitySetting(onSaved: () => void) {
  const moduleApi = useModuleApi();
  const [pending, setPending] = useState<boolean | null>(null);
  const { busy, error, run } = useAsyncAction();
  const save = (setting: CommunitySetting) => {
    setPending(setting.moduleCommunityRegistry);
    void run(
      async () => {
        await moduleApi.adminApi('/settings', {
          method: 'PUT',
          body: JSON.stringify(setting),
        });
        onSaved();
      },
      (e) => {
        setPending(null);
        return message(e);
      },
    );
  };
  return { pending, busy, error, save };
}

interface CommunityRowProps {
  status: StoreRegistry;
  onSaved: () => void;
}

/** The pinned community catalog, turned on and off by the `moduleCommunityRegistry` setting. */
export function CommunityRow({ status, onSaved }: Readonly<CommunityRowProps>) {
  const t = useT();
  const setting = useCommunitySetting(onSaved);
  return (
    <Surface elevated pad="none" radius="xl" p={16} gap={8}>
      <Row gap={8}>
        <Text variant="label" flex={1}>
          {t('admin.registriesCommunity')}
        </Text>
        <Switch
          checked={setting.pending ?? status.enabled}
          onCheckedChange={(enabled) => setting.save({ moduleCommunityRegistry: enabled })}
          label={t('admin.registriesCommunity')}
          disabled={setting.busy}
        />
      </Row>
      <Text variant="meta" color="textMuted">
        {t('admin.registriesCommunityDesc')}
      </Text>
      {setting.error && (
        <Text variant="meta" color="danger">
          {setting.error}
        </Text>
      )}
      <StatusLine status={status} />
    </Surface>
  );
}
