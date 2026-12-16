import type { StoreCatalog, StoreModule } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Button,
  CardSkeleton,
  Focusable,
  Grid,
  Icon,
  Progress,
  Row,
  Surface,
  Text,
} from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { canUpdate, matchesQuery } from '#admin/shared/module-api/module-api';
import { ModuleIcon } from '#admin/features/modules/module-icon.component';
import { OFFICIAL_SOURCE, sourceName } from '#admin/features/modules/module-identity';
import { NoMatch } from '#admin/features/modules/module-installed.component';
import {
  type ActiveModule,
  type OpModule,
  opPct,
  PHASE_KEY,
  runningPct,
} from '#admin/features/modules/module-ops';
import {
  refusedAsInstalled,
  useNewestText,
  useRefusalText,
} from '#admin/features/modules/module-refusal';

const CARD_STATES = { hover: { bg: 'tint/4' }, press: { bg: 'tint/8' } } as const;

/** A module's live progress in a small space: the phase above a thin bar. */
export function OpProgress({ op }: Readonly<{ op: OpModule }>) {
  const t = useT();
  const pct = opPct(op);
  return (
    <Box w={112} shrink={0}>
      <Row between mb={4}>
        <Text variant="overline" color="textDim">
          {t(PHASE_KEY[op.phase])}
        </Text>
        {pct !== null && op.phase === 'download' ? (
          <Text variant="overline" color="textDim">
            {pct}%
          </Text>
        ) : null}
      </Row>
      <Progress value={runningPct(op.phase, pct) / 100} thickness={4} rounded />
    </Box>
  );
}

function Installed() {
  const t = useT();
  return (
    <Row shrink={0} gap={4}>
      <Icon name="circle-check-filled" size={15} color="success" />
      <Text variant="meta" color="success">
        {t('admin.modulesInstalled')}
      </Text>
    </Row>
  );
}

interface CardHandlers {
  onOpen: () => void;
  onInstall: () => void;
  onUpdate: () => void;
}

interface CardProps extends CardHandlers {
  m: StoreModule;
  op: OpModule | undefined;
}

function CardAction({ m, op, onInstall, onUpdate }: Readonly<CardProps>) {
  const t = useT();
  if (op) {
    return <OpProgress op={op} />;
  }
  if (canUpdate(m)) {
    return (
      <Button variant="primary" size="sm" label={t('admin.modulesUpdate')} onPress={onUpdate} />
    );
  }
  if (m.installedVersion && !refusedAsInstalled(m)) {
    return <Installed />;
  }
  if (!m.compatible) {
    return <Badge tone="neutral">{t('admin.modulesIncompatible')}</Badge>;
  }
  return <Button variant="glass" size="sm" label={t('admin.modulesInstall')} onPress={onInstall} />;
}

function offeredSize(m: StoreModule): number | null {
  const offered = m.compatible && (!m.installedVersion || m.updateAvailable);
  return offered && m.size ? m.size : null;
}

function Facts({ m }: Readonly<{ m: StoreModule }>) {
  const t = useT();
  const fmt = useFormat();
  const size = offeredSize(m);
  const official = m.source === OFFICIAL_SOURCE;
  const version = `v${m.installedVersion ?? m.version}`;
  return (
    <Row wrap gap={6} mt={2}>
      <Text variant="meta" color="textDim">
        {size === null ? version : `${version} · ${fmt.bytes(size)}`}
      </Text>
      <Text variant="meta" color={official ? 'accentText' : 'textDim'}>
        · {sourceName(t, m.source)}
      </Text>
      {m.library ? (
        <Text variant="meta" color="textDim">
          · {t('admin.modulesLibraryChip')}
        </Text>
      ) : null}
      {canUpdate(m) ? (
        <Text variant="meta" color="accentText">
          · {t('admin.modulesUpdateChip', { version: m.version })}
        </Text>
      ) : null}
    </Row>
  );
}

function Notes({ m, description }: Readonly<{ m: StoreModule; description: string }>) {
  const refusal = useRefusalText(m);
  const newest = useNewestText(m);
  return (
    <>
      {description ? (
        <Text variant="meta" color="textMuted" lines={2} mt={4}>
          {description}
        </Text>
      ) : null}
      {refusal ? (
        <Text variant="meta" color={m.updateBlocked ? 'textDim' : 'danger'} mt={4}>
          {refusal}
        </Text>
      ) : null}
      {newest ? (
        <Text variant="meta" color="textDim" mt={4}>
          {newest}
        </Text>
      ) : null}
    </>
  );
}

function StoreCard(props: Readonly<CardProps>) {
  const { m, onOpen } = props;
  const words = moduleWords(m, useLocale());
  const dimmed = !m.compatible && (!m.installedVersion || refusedAsInstalled(m));
  return (
    <Focusable asChild states={CARD_STATES} label={words.name}>
      <Surface
        asChild
        elevated
        pad="none"
        radius="xl"
        p={16}
        gap={12}
        row
        flex
        align="flex-start"
        opacity={dimmed ? 0.7 : 1}
      >
        <Pressable onPress={onOpen}>
          <Box mt={2}>
            <ModuleIcon src={m.icon} size={40} />
          </Box>
          <Box flex minW={0}>
            <Row between gap={12}>
              <Text variant="label" flex={1}>
                {words.name}
              </Text>
              <CardAction {...props} />
            </Row>
            <Facts m={m} />
            <Notes m={m} description={words.description} />
          </Box>
        </Pressable>
      </Surface>
    </Focusable>
  );
}

function CatalogDown({ error }: Readonly<{ error: string }>) {
  const t = useT();
  return (
    <Surface elevated pad="none" radius="xl" p={20} gap={8}>
      <Text variant="label" color="danger">
        {t('admin.modulesCatalogError')}
      </Text>
      <Text variant="meta" color="textMuted">
        {error}
      </Text>
      <Text variant="meta" color="textMuted">
        {t('admin.modulesCatalogErrorHint')}
      </Text>
    </Surface>
  );
}

function Loading() {
  return (
    <Grid min={320} gap={12}>
      <CardSkeleton />
      <CardSkeleton />
      <CardSkeleton />
      <CardSkeleton />
    </Grid>
  );
}

interface StoreGridProps {
  catalog: StoreCatalog | null;
  query: string;
  active: Map<string, ActiveModule>;
  onOpen: (id: string) => void;
  onInstall: (id: string) => void;
  onUpdate: (id: string) => void;
}

function shownIn(catalog: StoreCatalog, query: string): StoreModule[] {
  return catalog.modules
    .filter((m) => matchesQuery(m, query))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Every module the registries offer, with this server's verdict on each.
 *  Only a catalog with no module at all and an error is a failure: one
 *  registry down among several still leaves a catalog to browse. */
export function StoreGrid({ catalog, query, active, ...on }: Readonly<StoreGridProps>) {
  if (!catalog) {
    return <Loading />;
  }
  if (catalog.modules.length === 0 && catalog.error) {
    return <CatalogDown error={catalog.error} />;
  }
  const shown = shownIn(catalog, query);
  if (shown.length === 0) {
    return <NoMatch query={query} />;
  }
  return (
    <Grid min={320} gap={12}>
      {shown.map((m) => (
        <StoreCard
          key={m.id}
          m={m}
          op={active.get(m.id)}
          onOpen={() => on.onOpen(m.id)}
          onInstall={() => on.onInstall(m.id)}
          onUpdate={() => on.onUpdate(m.id)}
        />
      ))}
    </Grid>
  );
}
