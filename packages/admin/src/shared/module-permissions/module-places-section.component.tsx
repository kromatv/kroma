import type { StoreModule } from '@kromatv/client/modules';
import { useLocale, useT } from '@kromatv/ui';
import { Box, Icon, type IconName, Row, Text } from '@kromatv/ui/kit';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { SectionLabel } from '#admin/shared/page/section-label.component';
import {
  type ModulePlace,
  modulePlaces,
  type NamedModule,
  nameAmong,
  namedPlaces,
  type PlaceSource,
  type PlaceWords,
  placeKeys,
} from '#admin/shared/module-permissions/module-places';
import { GLYPH_SIZE } from '#admin/shared/module-permissions/module-permissions-view';

interface PlaceRow extends PlaceSource {
  id: string;
  name: string;
  installedVersion?: string | null;
}

function consentPlaceKeys(rows: readonly PlaceRow[], installed: readonly AdminModule[]): string[] {
  return rows.flatMap((row) => {
    const current = row.installedVersion ? installed.find((one) => one.id === row.id) : undefined;
    const before = new Set(current ? placeKeys(current) : []);
    return placeKeys(row).filter((key) => !before.has(key));
  });
}

function placeIcon(key: string): IconName {
  if (key === 'home-row') {
    return 'home';
  }
  if (key.endsWith('.actions')) {
    return 'dots';
  }
  return key.includes('/') ? 'puzzle' : 'layout';
}

function usePlaceWords(known: readonly NamedModule[]): PlaceWords {
  const t = useT();
  return { t, nameOf: nameAmong(known, useLocale()) };
}

function PlaceRows({ places }: Readonly<{ places: readonly ModulePlace[] }>) {
  return (
    <Box>
      {places.map((place) => (
        <Row key={place.key} gap={14} align="center" py={5}>
          <Icon name={placeIcon(place.key)} size={GLYPH_SIZE} color="glyph" />
          <Text variant="meta" shrink={1}>
            {place.label}
          </Text>
        </Row>
      ))}
    </Box>
  );
}

/** Where an install's modules will show up in the app, said once for all of
 *  them. An update lists only where it adds them. Nothing when they fill no
 *  place. */
export function ConsentPlaces({
  rows,
  installed,
  updating,
}: Readonly<{ rows: readonly PlaceRow[]; installed: readonly AdminModule[]; updating: boolean }>) {
  const words = usePlaceWords([...installed, ...rows]);
  const places = namedPlaces(consentPlaceKeys(rows, installed), words);
  if (places.length === 0) {
    return null;
  }
  const heading = updating
    ? words.t('admin.modulePlaces.titleAdded')
    : words.t('admin.modulePlaces.title', { count: rows.length });
  return (
    <Box gap={8}>
      <Text variant="label" accessibilityRole="header">
        {heading}
      </Text>
      <PlaceRows places={places} />
    </Box>
  );
}

/** Where a module shows up in the app, on its page. A page of another module
 *  is named after it when `known` holds it. Nothing when the module fills no
 *  place or does not say. */
export function ModulePlacesSection({
  source,
  known,
}: Readonly<{ source: PlaceSource | undefined; known: readonly NamedModule[] }>) {
  const words = usePlaceWords(known);
  const places = source ? modulePlaces(source, words) : [];
  if (places.length === 0) {
    return null;
  }
  return (
    <Box>
      <SectionLabel>{words.t('admin.modulePlaces.title', { count: 1 })}</SectionLabel>
      <PlaceRows places={places} />
    </Box>
  );
}

/** Where a module shows up, on its page in Admin → Modules: as installed when
 *  it is, else as its catalog row says. Other modules' pages are named after
 *  the installed modules and the catalog's. */
export function DetailPlaces({
  installed,
  entry,
  all,
  catalog,
}: Readonly<{
  installed: AdminModule | undefined;
  entry: StoreModule | undefined;
  all: readonly AdminModule[];
  catalog: { modules: StoreModule[] } | null | undefined;
}>) {
  return (
    <ModulePlacesSection
      source={installed ?? entry}
      known={[...all, ...(catalog?.modules ?? [])]}
    />
  );
}
