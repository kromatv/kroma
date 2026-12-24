import type { StoreCatalog, StoreModule } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import {
  Box,
  CardSkeleton,
  Focusable,
  Grid,
  ListRow,
  Row,
  Surface,
  styles,
  TableSkeleton,
  Text,
  useBreakpoint,
  useStyles,
} from '@kromatv/ui/kit';
import { canUpdate, matchesQuery } from '#admin/shared/module-api/module-api';
import { ModuleIcon } from '#admin/features/modules/module-icon.component';
import { OFFICIAL_SOURCE, sourceName } from '#admin/features/modules/module-identity';
import { NoMatch } from '#admin/features/modules/module-installed.component';
import type { ActiveModule } from '#admin/features/modules/module-ops';
import {
  refusedAsInstalled,
  useNewestText,
  useRefusalText,
} from '#admin/features/modules/module-refusal';
import {
  StoreAction,
  type StoreItemProps,
} from '#admin/features/modules/module-store-action.component';
import { StoreRow } from '#admin/features/modules/module-store-row.component';

const CARD_STATES = { hover: { bg: 'tint/4' }, press: { bg: 'tint/8' } } as const;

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

function StoreCard(props: Readonly<StoreItemProps>) {
  const { m, onOpen } = props;
  const s = useStyles(sDefinition);
  const words = moduleWords(m, useLocale());
  const dimmed = !m.compatible && (!m.installedVersion || refusedAsInstalled(m));
  return (
    <Surface elevated pad="none" radius="xl" flex opacity={dimmed ? 0.7 : 1}>
      <Focusable states={CARD_STATES} label={words.name} onPress={onOpen} style={s.card}>
        <Box mt={2}>
          <ModuleIcon src={m.icon} size={40} />
        </Box>
        <Box flex minW={0}>
          <Row between gap={12}>
            <Text variant="label" flex={1}>
              {words.name}
            </Text>
            <StoreAction {...props} />
          </Row>
          <Facts m={m} />
          <Notes m={m} description={words.description} />
        </Box>
      </Focusable>
    </Surface>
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
  if (useBreakpoint() === 'base') {
    return <TableSkeleton rows={6} />;
  }
  return (
    <Box aria-busy>
      <Grid min={320} gap={12}>
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </Grid>
    </Box>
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

function StoreItems({ items }: Readonly<{ items: readonly StoreItemProps[] }>) {
  if (useBreakpoint() === 'base') {
    return (
      <ListRow.Group>
        {items.map((item) => (
          <StoreRow key={item.m.id} {...item} />
        ))}
      </ListRow.Group>
    );
  }
  return (
    <Grid min={320} gap={12}>
      {items.map((item) => (
        <StoreCard key={item.m.id} {...item} />
      ))}
    </Grid>
  );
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
    <StoreItems
      items={shown.map((m) => ({
        m,
        op: active.get(m.id),
        onOpen: () => on.onOpen(m.id),
        onInstall: () => on.onInstall(m.id),
        onUpdate: () => on.onUpdate(m.id),
      }))}
    />
  );
}

const sDefinition = styles({
  card: { row: true, align: 'flex-start', gap: 12, p: 16, radius: 'xl', flex: true },
});
