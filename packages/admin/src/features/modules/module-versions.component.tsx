import type { StoreVersion } from '@kromatv/client/modules';
import { formatDay } from '@kromatv/core';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import { Box, Button, ListRow, Section, Skeleton, Switch, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { versionRefusalText } from '#admin/features/modules/module-refusal';
import type { KnownModule } from '#admin/features/modules/module-relations';
import { useModuleKeep, useModuleVersions } from '#admin/features/modules/use-module-versions.hook';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { firstRead, Polled } from '#admin/shared/page/poll-status.component';
import { Pill } from '#admin/shared/pills/pill.component';

const SHOWN = 4;
const MORE = 20;

interface VersionRowProps {
  version: StoreVersion;
  current: boolean;
  onInstall: () => void;
}

function useVersionHint(version: StoreVersion): string {
  const t = useT();
  const locale = useLocale();
  const day = formatDay(version.releasedAt?.slice(0, 10), locale);
  return [day, versionRefusalText(version, t)].filter(Boolean).join(' · ');
}

function VersionRow({ version, current, onInstall }: Readonly<VersionRowProps>) {
  const t = useT();
  const fmt = useFormat();
  const hint = useVersionHint(version);
  const offered = version.compatible && !current;
  return (
    <ListRow.Root size="sm" chevron={offered} onPress={offered ? onInstall : undefined}>
      <ListRow.Label>
        <Text variant="label" color={version.compatible ? 'text' : 'textDim'}>
          {`v${version.version}`}
        </Text>
      </ListRow.Label>
      {hint ? <ListRow.Hint>{hint}</ListRow.Hint> : null}
      <ListRow.Trailing>
        {current ? (
          <Pill ink="accentText" bg="accentSoft" variant="overline">
            {t('admin.modulesInstalled')}
          </Pill>
        ) : null}
        {offered && version.size ? (
          <Text variant="meta" color="textMuted">
            {fmt.bytes(version.size)}
          </Text>
        ) : null}
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

interface VersionListProps {
  versions: readonly StoreVersion[];
  installed: string | undefined;
  onInstall: (version: string) => void;
}

function VersionList({ versions, installed, onInstall }: Readonly<VersionListProps>) {
  const t = useT();
  const [shown, setShown] = useState(SHOWN);
  return (
    <Box gap={12}>
      <ListRow.Group size="sm">
        {versions.slice(0, shown).map((version) => (
          <VersionRow
            key={version.version}
            version={version}
            current={version.version === installed}
            onInstall={() => onInstall(version.version)}
          />
        ))}
      </ListRow.Group>
      {versions.length > shown ? (
        <Button
          variant="glass"
          size="sm"
          label={t('admin.moduleStore.versionsMore')}
          onPress={() => setShown((was) => was + MORE)}
        />
      ) : null}
    </Box>
  );
}

function KeepRow({ module, onKept }: Readonly<{ module: AdminModule; onKept: () => void }>) {
  const t = useT();
  const { held, busy, error, toggle } = useModuleKeep(module, onKept);
  const label = t('admin.moduleStore.versionKeep', { version: module.version });
  return (
    <ListRow.Group size="sm">
      <ListRow.Root size="sm">
        <ListRow.Label>{label}</ListRow.Label>
        <ListRow.Hint>{error ?? t('admin.moduleStore.versionKeepHint')}</ListRow.Hint>
        <ListRow.Trailing>
          <Switch checked={held} onCheckedChange={busy ? undefined : toggle} label={label} />
        </ListRow.Trailing>
      </ListRow.Root>
    </ListRow.Group>
  );
}

interface ModuleVersionsProps {
  module: KnownModule;
  onInstall: (version: string) => void;
  onKept: () => void;
}

/** The versions of a module its registry serves, each one pressed to install
 *  it, with what keeps this server from the ones it refuses, and the switch
 *  that keeps the installed one from being updated. */
export function ModuleVersions({ module, onInstall, onKept }: Readonly<ModuleVersionsProps>) {
  const t = useT();
  const { id, installed } = module;
  const versions = firstRead(useModuleVersions(id));
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.moduleStore.versions')}</Section.Title>
      </Section.Header>
      <Box gap={16}>
        {installed ? <KeepRow module={installed} onKept={onKept} /> : null}
        <Polled poll={versions} waiting={<Skeleton w="100%" h={180} radius="xl" />}>
          {(all) => (
            <VersionList versions={all} installed={installed?.version} onInstall={onInstall} />
          )}
        </Polled>
      </Box>
    </Section.Root>
  );
}
