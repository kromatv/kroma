import type { MessageKey } from '@kromatv/i18n';
import { useLocale, useT } from '@kromatv/ui';
import { Grid, Section, ShelfTile, Text } from '@kromatv/ui/kit';
import { useIconOf } from '#admin/features/modules/module-icon.component';
import { wordsOf } from '#admin/features/modules/module-identity';
import type { KnownModule, Relations } from '#admin/features/modules/module-relations';

const TILE = 260;

interface Standing {
  title: MessageKey;
  color: 'success' | 'textDim' | 'danger';
}

const MISSING: Standing = { title: 'admin.moduleStore.missing', color: 'danger' };

function standingOf({ installed }: KnownModule): Standing | null {
  if (!installed) {
    return null;
  }
  return installed.enabled
    ? { title: 'admin.modulesInstalled', color: 'success' }
    : { title: 'admin.modulesDisabled', color: 'textDim' };
}

interface RelatedProps {
  module: KnownModule;
  missed: boolean;
  onOpen: (id: string) => void;
}

function Related({ module, missed, onOpen }: Readonly<RelatedProps>) {
  const t = useT();
  const words = wordsOf(module, useLocale());
  const standing = standingOf(module) ?? (missed ? MISSING : null);
  return (
    <ShelfTile.Root onPress={() => onOpen(module.id)}>
      <ShelfTile.Media src={useIconOf(module)} />
      <ShelfTile.Label>{words.name}</ShelfTile.Label>
      {words.tagline ? <ShelfTile.Hint>{words.tagline}</ShelfTile.Hint> : null}
      {standing ? (
        <Text variant="meta" color={standing.color}>
          {t(standing.title)}
        </Text>
      ) : null}
    </ShelfTile.Root>
  );
}

const GROUPS = [
  { list: 'requires', title: 'admin.moduleStore.requires' },
  { list: 'worksWith', title: 'admin.moduleStore.worksWith' },
  { list: 'addons', title: 'admin.modulesAddons' },
  { list: 'usedBy', title: 'admin.moduleStore.usedBy' },
] as const satisfies readonly { list: keyof Relations; title: MessageKey }[];

interface RelationsProps {
  relations: Relations;
  held: boolean;
  onOpen: (id: string) => void;
}

/** The other modules a module's page leads to: those it needs, those it can
 *  use, those made to add to it and those that count on it. On the page of a
 *  module the server holds, one it needs and lacks is said to be missing. */
export function RelatedModules({ relations, held, onOpen }: Readonly<RelationsProps>) {
  const t = useT();
  return GROUPS.filter(({ list }) => relations[list].length > 0).map(({ list, title }) => (
    <Section.Root key={list}>
      <Section.Header>
        <Section.Title>{t(title)}</Section.Title>
      </Section.Header>
      <Grid min={TILE} gap={24} rowGap={20}>
        {relations[list].map((module) => (
          <Related
            key={module.id}
            module={module}
            missed={held && list === 'requires'}
            onOpen={onOpen}
          />
        ))}
      </Grid>
    </Section.Root>
  ));
}
