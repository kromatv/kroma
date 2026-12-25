import type { CacheInfo } from '@kromatv/client/admin';
import { SettingLine, useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Button, ListRow, Section, Text } from '@kromatv/ui/kit';
import { CacheLimitSelect } from '#admin/features/storage/cache-limit-select.component';
import { NOT_MEASURED } from '#admin/features/storage/storage-usage';
import {
  type DangerWords,
  useDangerQuestion,
} from '#admin/shared/dialogs/use-danger-question.hook';

const IMAGE_CACHE_SIZES = ['40 Go', '80 Go', '120 Go', '256 Go'];
const TRANSCODE_CACHE_SIZES = ['10 Go', '20 Go', '50 Go', '100 Go'];

interface MaintenanceProps {
  cache: CacheInfo;
  reload: () => Promise<void>;
}

interface DangerAction {
  title: string;
  desc: string;
  label: string;
  busyLabel: string;
  ask?: () => Promise<boolean>;
  act: () => Promise<void>;
}

function DangerRow({ action }: Readonly<{ action: DangerAction }>) {
  const { busy, run } = useAsyncAction();
  const press = async () => {
    if (action.ask && !(await action.ask())) {
      return;
    }
    await run(action.act);
  };
  return (
    <SettingLine label={action.title} hint={action.desc}>
      <Button
        variant="glass"
        size="sm"
        label={busy ? action.busyLabel : action.label}
        loading={busy}
        onPress={() => void press()}
      />
    </SettingLine>
  );
}

const RESET_WORDS: DangerWords = {
  title: 'admin.resetMetadata',
  message: 'admin.resetMetadataConfirm',
  confirm: 'admin.resetMetadataBtn',
  cancel: 'common.cancel',
};

function useDangerActions({ cache, reload }: MaintenanceProps): DangerAction[] {
  const t = useT();
  const fmt = useFormat();
  const { client } = useAdminHost();
  const askReset = useDangerQuestion(RESET_WORDS);
  const clear: DangerAction = {
    title: t('admin.clearCache'),
    desc: t('admin.clearCacheDesc', {
      size: cache.imagesMeasured ? fmt.bytes(cache.bytes) : NOT_MEASURED,
    }),
    label: t('admin.clearNow'),
    busyLabel: t('admin.clearing'),
    act: () => client.admin.clearCache().then(reload),
  };
  const reset: DangerAction = {
    title: t('admin.resetMetadata'),
    desc: t('admin.resetMetadataDesc'),
    label: t('admin.resetMetadataBtn'),
    busyLabel: t('admin.resetting'),
    ask: askReset,
    act: () => client.admin.resetMetadata().then(reload),
  };
  return [clear, reset];
}

interface Limit {
  field: string;
  title: string;
  desc: string;
  value: string;
  sizes: readonly string[];
}

function useLimits(cache: CacheInfo): Limit[] {
  const t = useT();
  return [
    {
      field: 'cacheLimit',
      title: t('admin.cacheLimit'),
      desc: t('admin.cacheLimitDesc'),
      value: cache.limit,
      sizes: IMAGE_CACHE_SIZES,
    },
    {
      field: 'transcodeCacheLimit',
      title: t('admin.transcodeCacheLimit'),
      desc: t('admin.transcodeCacheLimitDesc'),
      value: cache.transcodeLimit,
      sizes: TRANSCODE_CACHE_SIZES,
    },
  ];
}

function LimitRow({ limit, reload }: Readonly<{ limit: Limit; reload: () => Promise<void> }>) {
  const { client } = useAdminHost();
  const save = (next: string) =>
    void client.admin.updateSettings({ [limit.field]: next }).then(reload);
  return (
    <SettingLine label={limit.title} hint={limit.desc}>
      <CacheLimitSelect
        label={limit.title}
        value={limit.value}
        sizes={limit.sizes}
        onChange={save}
      />
    </SettingLine>
  );
}

function CacheFolder({ dir }: Readonly<{ dir: string }>) {
  const t = useT();
  return (
    <SettingLine label={t('admin.transcodeCacheFolder')} hint={t('admin.transcodeCacheFolderDesc')}>
      <Text variant="meta" color="text/60" textAlign="end">
        {dir}
      </Text>
    </SettingLine>
  );
}

/** Where the server keeps its caches, how big each may grow, and the two
 *  buttons that empty them. */
export function CacheMaintenance({ cache, reload }: Readonly<MaintenanceProps>) {
  const t = useT();
  const limits = useLimits(cache);
  const actions = useDangerActions({ cache, reload });
  const rows = [
    <CacheFolder key="folder" dir={cache.dir} />,
    ...limits.map((limit) => <LimitRow key={limit.field} limit={limit} reload={reload} />),
    ...actions.map((action) => <DangerRow key={action.title} action={action} />),
  ];
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.cacheMaintenance')}</Section.Title>
      </Section.Header>
      <ListRow.Group>{rows}</ListRow.Group>
    </Section.Root>
  );
}
