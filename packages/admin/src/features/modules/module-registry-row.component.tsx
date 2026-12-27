import type { StoreModule, StoreRegistry } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { Box, ListRow, Row, Switch, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ModuleIcon } from '#admin/features/modules/module-icon.component';
import { registryPlace } from '#admin/features/modules/registry-host';
import { faceOf } from '#admin/features/modules/registry-kind';
import type { Registries } from '#admin/features/modules/use-registries.hook';

const SHOWN = 8;

function useWords(registry: StoreRegistry) {
  const t = useT();
  const { name, about } = faceOf(registry);
  return {
    name: name ? t(name) : registry.name || registry.url,
    about: about ? t(about) : registryPlace(registry),
  };
}

function State({ registry }: Readonly<{ registry: StoreRegistry }>) {
  const t = useT();
  if (!registry.enabled) {
    return <ListRow.Hint>{t('admin.modulesDisabled')}</ListRow.Hint>;
  }
  const problem = registry.error ?? registry.skipped;
  if (problem) {
    return (
      <ListRow.Hint>
        <Text color="danger">{problem}</Text>
      </ListRow.Hint>
    );
  }
  const hidden = registry.shadowed.length;
  return (
    <ListRow.Hint>
      {[
        t('admin.registriesModuleCount', { count: registry.moduleCount }),
        hidden > 0 ? t('admin.registriesShadowed', { count: hidden }) : null,
      ]
        .filter(Boolean)
        .join(' · ')}
    </ListRow.Hint>
  );
}

function Served({ modules }: Readonly<{ modules: readonly StoreModule[] }>) {
  return modules.length > 0 ? (
    <Row gap={6} pt={8} wrap maxH={40} overflow="hidden">
      {modules.slice(0, SHOWN).map(({ id, icon }) => (
        <ModuleIcon key={id} src={icon} size={32} radius="md" />
      ))}
    </Row>
  ) : null;
}

interface TurnProps {
  registry: StoreRegistry;
  name: string;
  busy: boolean;
  onTurn: Registries['turn'];
}

function TurnSwitch({ registry, name, busy, onTurn }: Readonly<TurnProps>) {
  const [asked, setAsked] = useState<boolean | null>(null);
  const ask = async (next: Pick<StoreRegistry, 'enabled'>) => {
    setAsked(next.enabled);
    await onTurn(registry, next);
    setAsked(null);
  };
  return (
    <Box shrink={0} pe={12}>
      <Switch
        checked={asked ?? registry.enabled}
        onCheckedChange={(enabled) => void ask({ enabled })}
        label={name}
        disabled={busy}
      />
    </Box>
  );
}

interface RegistryRowProps extends Omit<TurnProps, 'name'> {
  modules: readonly StoreModule[];
  onEdit: () => void;
}

/** One registry: whose it is, what it serves or why it cannot be read, and the
 *  switch of one that can be turned off. A press opens its address, but for
 *  the community's, which has none to change. */
export function RegistryRow({ modules, onEdit, ...turn }: Readonly<RegistryRowProps>) {
  const { registry } = turn;
  const { name, about } = useWords(registry);
  return (
    <Row>
      <Box flex minW={0}>
        <ListRow.Root
          icon={faceOf(registry).icon}
          chevron={registry.official}
          onPress={registry.community ? undefined : onEdit}
        >
          <ListRow.Label>{name}</ListRow.Label>
          <ListRow.Hint>{about}</ListRow.Hint>
          <State registry={registry} />
          <Served modules={modules} />
        </ListRow.Root>
      </Box>
      {registry.official ? null : <TurnSwitch {...turn} name={name} />}
    </Row>
  );
}
