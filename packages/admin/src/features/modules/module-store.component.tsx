import type { StoreCatalog, StoreModule } from '@kromatv/client/modules';
import { useLocale, useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Chip,
  Grid,
  Icon,
  ListRow,
  Row,
  ScrollArea,
  Section,
  Skeleton,
  Surface,
  Text,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { Featured } from '#admin/features/modules/module-featured.component';
import { NoMatch } from '#admin/features/modules/module-no-match.component';
import type { ActiveModule } from '#admin/features/modules/module-ops';
import {
  featuredIn,
  foundIn,
  SHELF,
  type Shelf,
  shelvesOf,
  type StockedShelf,
} from '#admin/features/modules/module-shelves';
import { StoreTile } from '#admin/features/modules/module-store-tile.component';

const TILE = 320;
const ON_FRONT = 6;

interface StoreFrontProps {
  catalog: StoreCatalog | null;
  query: string;
  active: Map<string, ActiveModule>;
  updates: number;
  onOpen: (id: string) => void;
  onInstall: (id: string) => void;
  onUpdate: (id: string) => void;
  onUpdates: () => void;
}

type TileHandlers = Pick<StoreFrontProps, 'active' | 'onOpen' | 'onInstall' | 'onUpdate'>;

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

function TileSkeleton() {
  return (
    <Row gap={14} align="center">
      <Skeleton w={60} h={60} radius="lg" />
      <Box flex gap={8}>
        <Skeleton w="45%" h={14} radius="sm" />
        <Skeleton w="85%" h={12} radius="sm" />
      </Box>
    </Row>
  );
}

function Loading() {
  return (
    <Box gap={32} aria-busy>
      <Skeleton w="100%" h={208} radius="xl" />
      <Grid min={TILE} gap={32} rowGap={24}>
        <TileSkeleton />
        <TileSkeleton />
        <TileSkeleton />
        <TileSkeleton />
        <TileSkeleton />
        <TileSkeleton />
      </Grid>
    </Box>
  );
}

function Tiles({
  modules,
  active,
  ...on
}: Readonly<TileHandlers & { modules: readonly StoreModule[] }>) {
  return (
    <Grid min={TILE} gap={32} rowGap={24}>
      {modules.map((m) => (
        <StoreTile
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

interface ShelfChipsProps {
  shelves: readonly StockedShelf[];
  picked: Shelf | null;
  onPick: (shelf: Shelf | null) => void;
}

function ShelfChips({ shelves, picked, onPick }: Readonly<ShelfChipsProps>) {
  const t = useT();
  return (
    <ScrollArea orientation="horizontal" label={t('admin.moduleStore.shelves')}>
      <Row gap={8} py={2}>
        <Chip
          variant="outline"
          label={t('admin.moduleStore.shelfAll')}
          active={picked === null}
          onPress={() => onPick(null)}
        />
        {shelves.map(({ shelf }) => (
          <Chip
            key={shelf}
            variant="outline"
            icon={SHELF[shelf].icon}
            label={t(SHELF[shelf].title)}
            active={picked === shelf}
            onPress={() => onPick(shelf)}
          />
        ))}
      </Row>
    </ScrollArea>
  );
}

function UpdatesLine({ count, onPress }: Readonly<{ count: number; onPress: () => void }>) {
  const t = useT();
  if (count === 0) {
    return null;
  }
  return (
    <ListRow.Group>
      <ListRow.Root chevron onPress={onPress}>
        <ListRow.Leading>
          <Icon name="circle-arrow-up" size={20} color="accentText" />
        </ListRow.Leading>
        <ListRow.Label>{t('admin.modulesUpdatesCount', { count })}</ListRow.Label>
      </ListRow.Root>
    </ListRow.Group>
  );
}

function ShelfSection({
  stocked,
  onAll,
  ...handlers
}: Readonly<TileHandlers & { stocked: StockedShelf; onAll: () => void }>) {
  const t = useT();
  const { shelf, modules } = stocked;
  return (
    <Section.Root gap={0}>
      <Section.Header>
        <Section.Title size="shelf">{t(SHELF[shelf].title)}</Section.Title>
        {modules.length > ON_FRONT ? (
          <Button
            variant="ghost"
            size="sm"
            iconRight="chevron-right"
            label={t('admin.moduleStore.seeAll')}
            onPress={onAll}
          />
        ) : null}
      </Section.Header>
      <Tiles modules={modules.slice(0, ON_FRONT)} {...handlers} />
    </Section.Root>
  );
}

interface ShopProps extends Omit<StoreFrontProps, 'catalog'> {
  catalog: StoreCatalog;
}

function Front({
  catalog,
  updates,
  onUpdates,
  shelves,
  onShelf,
  ...handlers
}: Readonly<
  Omit<ShopProps, 'query'> & {
    shelves: readonly StockedShelf[];
    onShelf: (shelf: Shelf) => void;
  }
>) {
  return (
    <>
      <UpdatesLine count={updates} onPress={onUpdates} />
      <Featured modules={featuredIn(catalog)} onOpen={handlers.onOpen} />
      {shelves.map((stocked) => (
        <ShelfSection
          key={stocked.shelf}
          stocked={stocked}
          onAll={() => onShelf(stocked.shelf)}
          {...handlers}
        />
      ))}
    </>
  );
}

function Shop({ query, ...shop }: Readonly<ShopProps>) {
  const locale = useLocale();
  const [picked, setPicked] = useState<Shelf | null>(null);
  const shelves = shelvesOf(shop.catalog.modules, locale);
  const onShelves = shelves
    .filter(({ shelf }) => picked === null || shelf === picked)
    .flatMap(({ modules }) => modules);
  const shown = foundIn(onShelves, query, locale);
  const whole = picked === null && !query.trim();
  return (
    <Box gap={28}>
      <ShelfChips shelves={shelves} picked={picked} onPick={setPicked} />
      {whole ? <Front {...shop} shelves={shelves} onShelf={setPicked} /> : null}
      {whole || shown.length === 0 ? null : <Tiles {...shop} modules={shown} />}
      {shown.length === 0 ? <NoMatch query={query} /> : null}
    </Box>
  );
}

/** The store's front: the shelves to pick from, the modules the official
 *  registry puts forward, then every shelf. Picking a shelf or typing a search
 *  leaves only the modules that answer. Only a catalog with no module at all
 *  and an error is a failure: one registry down among several still leaves a
 *  catalog to browse. */
export function StoreFront({ catalog, ...shop }: Readonly<StoreFrontProps>) {
  if (!catalog) {
    return <Loading />;
  }
  if (catalog.modules.length === 0 && catalog.error) {
    return <CatalogDown error={catalog.error} />;
  }
  return <Shop catalog={catalog} {...shop} />;
}
