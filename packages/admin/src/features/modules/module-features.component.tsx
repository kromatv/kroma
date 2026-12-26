import { useLocale, useT } from '@kromatv/ui';
import { Box, Button, Disclosure, Grid, ListRow, Section, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import {
  type Feature,
  featuresOf,
  type Team,
  teamsOf,
} from '#admin/features/modules/module-features';
import { useIconOf } from '#admin/features/modules/module-icon.component';
import { wordsOf } from '#admin/features/modules/module-identity';
import type { ActiveModule, OpModule } from '#admin/features/modules/module-ops';
import { PointsList } from '#admin/features/modules/module-points-list.component';
import type { KnownModule } from '#admin/features/modules/module-relations';
import { ModuleRow } from '#admin/features/modules/module-row.component';
import { OpProgress } from '#admin/features/modules/module-store-action.component';
import { listOf } from '#admin/shared/module-permissions/module-permissions-words';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const CARD = 340;

interface Handlers {
  active: Map<string, ActiveModule>;
  onOpen: (id: string) => void;
  onInstall: (id: string) => void;
}

function Standing({ module }: Readonly<{ module: KnownModule }>) {
  const t = useT();
  const on = module.installed?.enabled;
  return (
    <ListRow.Hint>
      <Text color={on ? 'success' : 'textDim'}>
        {t(on ? 'admin.modulesEnabled' : 'admin.modulesDisabled')}
      </Text>
    </ListRow.Hint>
  );
}

interface BringerProps extends Pick<Handlers, 'onOpen' | 'onInstall'> {
  module: KnownModule;
  op: OpModule | undefined;
}

function Bringer({ module, op, onOpen, onInstall }: Readonly<BringerProps>) {
  const t = useT();
  const { name } = wordsOf(module, useLocale());
  const install = op ? (
    <OpProgress op={op} />
  ) : (
    <Button
      variant="glass"
      size="sm"
      label={t('admin.modulesInstall')}
      onPress={() => onInstall(module.id)}
    />
  );
  return (
    <ModuleRow
      icon={useIconOf(module)}
      name={name}
      onOpen={() => onOpen(module.id)}
      action={module.installed ? undefined : install}
    >
      {module.installed ? <Standing module={module} /> : null}
    </ModuleRow>
  );
}

function FeatureCard({ feature, active, ...on }: Readonly<Handlers & { feature: Feature }>) {
  const t = useT();
  return (
    <ListRow.Group size="md">
      <ListRow.Root icon={feature.icon}>
        <ListRow.Label>{t(feature.title)}</ListRow.Label>
        <ListRow.Hint>{t(feature.hint)}</ListRow.Hint>
      </ListRow.Root>
      {feature.modules.map((module) => (
        <Bringer key={module.id} module={module} op={active.get(module.id)} {...on} />
      ))}
    </ListRow.Group>
  );
}

function Shelf({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Section.Root gap={0}>
      <Section.Header>
        <Section.Title size="shelf">{title}</Section.Title>
      </Section.Header>
      {children}
    </Section.Root>
  );
}

function FeatureShelf({
  title,
  features,
  ...handlers
}: Readonly<Handlers & { title: string; features: readonly Feature[] }>) {
  return features.length > 0 ? (
    <Shelf title={title}>
      <Grid min={CARD} gap={16} rowGap={16}>
        {features.map((feature) => (
          <FeatureCard key={feature.point} feature={feature} {...handlers} />
        ))}
      </Grid>
    </Shelf>
  ) : null;
}

function TeamRow({ team, onOpen }: Readonly<{ team: Team; onOpen: (id: string) => void }>) {
  const t = useT();
  const locale = useLocale();
  const names = team.partners.map((partner) => wordsOf(partner, locale).name);
  return (
    <ModuleRow
      icon={useIconOf(team.module)}
      name={wordsOf(team.module, locale).name}
      onOpen={() => onOpen(team.module.id)}
    >
      <ListRow.Hint>{t('admin.moduleStore.teamedWith', { list: listOf(names, t) })}</ListRow.Hint>
    </ModuleRow>
  );
}

function Teams({
  teams,
  onOpen,
}: Readonly<{ teams: readonly Team[]; onOpen: (id: string) => void }>) {
  const t = useT();
  return teams.length > 0 ? (
    <Shelf title={t('admin.moduleStore.teams')}>
      <ListRow.Group size="md">
        {teams.map((team) => (
          <TeamRow key={team.module.id} team={team} onOpen={onOpen} />
        ))}
      </ListRow.Group>
    </Shelf>
  ) : null;
}

interface FeaturesListProps extends Handlers {
  modules: readonly AdminModule[];
  known: ReadonlyMap<string, KnownModule>;
}

/** What the modules let KROMA do, in the words of someone who runs a server:
 *  what it does now and with which module, what it could do and what to
 *  install for it, and which modules work together. The extension points
 *  behind all this are folded at the end, for who writes a module. */
export function FeaturesList({ modules, known, ...handlers }: Readonly<FeaturesListProps>) {
  const t = useT();
  const { held, offered } = featuresOf(known);
  return (
    <Box gap={28}>
      <Text variant="meta" color="textMuted">
        {t('admin.moduleStore.featuresHint')}
      </Text>
      {held.length + offered.length === 0 ? (
        <EmptyNote icon="apps" title="admin.moduleStore.featuresEmpty" />
      ) : null}
      <FeatureShelf title={t('admin.moduleStore.featuresHeld')} features={held} {...handlers} />
      <FeatureShelf
        title={t('admin.moduleStore.featuresOffered')}
        features={offered}
        {...handlers}
      />
      <Teams teams={teamsOf(known)} onOpen={handlers.onOpen} />
      <Disclosure.Root>
        <Disclosure.Trigger>{t('admin.moduleStore.forAuthors')}</Disclosure.Trigger>
        <Disclosure.Panel>
          <PointsList modules={modules} />
        </Disclosure.Panel>
      </Disclosure.Root>
    </Box>
  );
}
