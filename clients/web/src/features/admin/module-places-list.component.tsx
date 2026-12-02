import type { ModulePlaces, PlaceArrangement } from '@kromatv/client/modules';
import { useLocale, useT } from '@kromatv/ui';
import { Box, EmptyState, Row, Surface, Switch, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useAsyncAction } from '#web/features/admin/hooks';
import { type AdminModule, message } from '#web/features/admin/module-api';
import { MoveButtons } from '#web/features/admin/sign-in-methods.component';
import {
  type ModulePlace,
  nameAmong,
  orderedPlaces,
  type PlaceWords,
  placeKeys,
} from '#web/shared/lib/module-places';
import { useWebRuntime } from '#web/shared/lib/web-runtime';

type Arrangements = ModulePlaces['places'];

interface PlacedModule {
  id: string;
  name: string;
  shown: boolean;
}

interface ArrangedPlace extends ModulePlace {
  modules: PlacedModule[];
}

interface Change {
  place: string;
  module: string;
  shown: boolean;
}

interface Move {
  from: number;
  by: -1 | 1;
}

const PLACES_KEY = ['admin', 'modules', 'places'];
const UNRANKED = Number.MAX_SAFE_INTEGER;

function rankIn(arrangement: PlaceArrangement | undefined, id: string): number {
  const at = arrangement?.order.indexOf(id) ?? -1;
  return at < 0 ? UNRANKED : at;
}

function arrangedPlaces(
  modules: readonly AdminModule[],
  arrangements: Arrangements,
  words: PlaceWords,
): ArrangedPlace[] {
  const enabled = modules.filter((module) => module.enabled);
  return orderedPlaces(enabled.flatMap(placeKeys), words).map((place) => {
    const arrangement = arrangements[place.key];
    const filling = enabled
      .filter((module) => placeKeys(module).includes(place.key))
      .sort((a, b) => rankIn(arrangement, a.id) - rankIn(arrangement, b.id));
    return {
      key: place.key,
      label: place.label,
      modules: filling.map((module) => ({
        id: module.id,
        name: words.nameOf(module.id) ?? module.id,
        shown: !arrangement?.hidden.includes(module.id),
      })),
    };
  });
}

function moved(arrangements: Arrangements, place: ArrangedPlace, { from, by }: Move) {
  const ids = place.modules.map((module) => module.id);
  const upper = Math.min(from, from + by);
  const order = [
    ...ids.slice(0, upper),
    ...ids.slice(upper + 1, upper + 2),
    ...ids.slice(upper, upper + 1),
    ...ids.slice(upper + 2),
  ];
  const previous = arrangements[place.key] ?? { order: [], hidden: [] };
  const elsewhere = previous.order.filter((other) => !order.includes(other));
  return { ...arrangements, [place.key]: { ...previous, order: [...order, ...elsewhere] } };
}

function toggled(arrangements: Arrangements, { place, module, shown }: Change) {
  const previous = arrangements[place] ?? { order: [], hidden: [] };
  const hidden = previous.hidden.filter((other) => other !== module);
  return {
    ...arrangements,
    [place]: { ...previous, hidden: shown ? hidden : [...hidden, module] },
  };
}

function usePlaceArrangements() {
  const { client, queryClient } = useWebRuntime();
  const { data } = useQuery({ queryKey: PLACES_KEY, queryFn: () => client.modules.places() });
  const { busy, error, run } = useAsyncAction();
  const arrange = (next: Arrangements) =>
    run(async () => {
      queryClient.setQueryData(PLACES_KEY, await client.modules.arrangePlaces(next));
      await queryClient.invalidateQueries({ queryKey: ['modules'] });
      await queryClient.invalidateQueries({ queryKey: client.query.ui.actions().queryKey });
    }, message);
  return { arrangements: data?.places, busy, error, arrange };
}

/** Each place the enabled modules fill, with a switch that hides a module there
 *  and arrows that move it, saved for every account at once. */
export function PlacesList({ modules }: Readonly<{ modules: AdminModule[] | null | undefined }>) {
  const t = useT();
  const words = { t, nameOf: nameAmong(modules ?? [], useLocale()) };
  const { arrangements, busy, error, arrange } = usePlaceArrangements();
  const places = arrangements ? arrangedPlaces(modules ?? [], arrangements, words) : [];
  if (!arrangements || places.length === 0) {
    return arrangements ? <NoPlace /> : null;
  }
  return (
    <Box gap={12}>
      <Text variant="meta" color="textDim">
        {t('admin.modulePlaces.hint')}
      </Text>
      {error && (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      )}
      {places.map((place) => (
        <PlaceCard
          key={place.key}
          place={place}
          busy={busy}
          onMove={(move) => void arrange(moved(arrangements, place, move))}
          onShow={(change) => void arrange(toggled(arrangements, change))}
        />
      ))}
    </Box>
  );
}

function NoPlace() {
  const t = useT();
  return (
    <EmptyState.Root icon="apps">
      <EmptyState.Title>{t('admin.modulePlaces.empty')}</EmptyState.Title>
    </EmptyState.Root>
  );
}

type PlaceCardProps = Readonly<{
  place: ArrangedPlace;
  busy: boolean;
  onMove: (move: Move) => void;
  onShow: (change: Change) => void;
}>;

function PlaceCard({ place, busy, onMove, onShow }: PlaceCardProps) {
  const last = place.modules.length - 1;
  return (
    <Surface elevated pad="none" radius="xl" border="border">
      <Box px={20} py={16} gap={8}>
        <Text variant="label" accessibilityRole="header">
          {place.label}
        </Text>
        {place.modules.map((module, index) => (
          <PlacedRow
            key={module.id}
            module={module}
            first={busy || index === 0}
            last={busy || index === last}
            busy={busy}
            onMove={(by) => onMove({ from: index, by })}
            onShow={(shown) => onShow({ place: place.key, module: module.id, shown })}
          />
        ))}
      </Box>
    </Surface>
  );
}

type PlacedRowProps = Readonly<{
  module: PlacedModule;
  first: boolean;
  last: boolean;
  busy: boolean;
  onMove: (by: -1 | 1) => void;
  onShow: (shown: boolean) => void;
}>;

function PlacedRow({ module, first, last, busy, onMove, onShow }: PlacedRowProps) {
  const t = useT();
  return (
    <Row between gap={12}>
      <Box flex minW={0}>
        <Text lines={1} color={module.shown ? 'text' : 'textDim'}>
          {module.name}
        </Text>
      </Box>
      <MoveButtons name={module.name} first={first} last={last} onMove={onMove} />
      <Switch
        checked={module.shown}
        disabled={busy}
        label={t('admin.modulePlaces.show', { name: module.name })}
        onCheckedChange={onShow}
      />
    </Row>
  );
}
