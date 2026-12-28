import { type AdminModule, message } from '#admin/shared/module-api/module-api';
import { ModuleIcon, useInstalledIcon } from '#admin/features/modules/module-icon.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';
import {
  type ModulePlace,
  nameAmong,
  orderedPlaces,
  placeKeys,
  type PlaceWords,
} from '#admin/shared/module-permissions/module-places';
import { MoveButtons } from '#admin/shared/sign-in/sign-in-methods.component';
import type { ModulePlaces, PlaceArrangement } from '@kromatv/client/modules';
import { readsKey } from '@kromatv/client/query';
import { useLocale, useT } from '@kromatv/ui';
import { Box, ListRow, Section, styles, Switch, Text } from '@kromatv/ui/kit';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useQuery, useQueryClient } from '@tanstack/react-query';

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
const ICON_SIZE = 34;

const s = styles({ hidden: { opacity: 0.5 } });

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
  const keys = enabled.flatMap((module) => placeKeys(module));
  return orderedPlaces(keys, words).map((place) => {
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
  const { client } = useAdminHost();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: PLACES_KEY, queryFn: () => client.modules.places() });
  const { busy, error, run } = useAsyncAction();
  const arrange = (next: Arrangements) =>
    run(async () => {
      queryClient.setQueryData(PLACES_KEY, await client.modules.arrangePlaces(next));
      await queryClient.invalidateQueries({ queryKey: ['modules'] });
      await queryClient.invalidateQueries({ queryKey: readsKey(client.baseUrl, 'ui', 'actions') });
    }, message);
  return { arrangements: data?.places, busy, error, arrange };
}

interface ArrangedListProps {
  modules: readonly AdminModule[];
  arrangements: Arrangements;
  busy: boolean;
  error: string | null;
  arrange: (next: Arrangements) => Promise<unknown>;
}

function PlacesHint({ error }: Readonly<{ error: string | null }>) {
  const t = useT();
  return (
    <>
      <Text variant="meta" color="textDim">
        {t('admin.modulePlaces.hint')}
      </Text>
      {error ? (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      ) : null}
    </>
  );
}

function ArrangedList({
  modules,
  arrangements,
  busy,
  error,
  arrange,
}: Readonly<ArrangedListProps>) {
  const words = { t: useT(), nameOf: nameAmong(modules, useLocale()) };
  const places = arrangedPlaces(modules, arrangements, words);
  if (places.length === 0) {
    return <EmptyNote icon="apps" title="admin.modulePlaces.empty" />;
  }
  return (
    <Box gap={28}>
      <PlacesHint error={error} />
      {places.map((place) => (
        <PlaceSection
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

/** Each place the enabled modules fill, with a switch that hides a module there
 *  and arrows that move it, saved for every account at once. */
export function PlacesList({ modules }: Readonly<{ modules: AdminModule[] | null | undefined }>) {
  const { arrangements, ...saving } = usePlaceArrangements();
  if (!arrangements) {
    return null;
  }
  return <ArrangedList modules={modules ?? []} arrangements={arrangements} {...saving} />;
}

type PlaceSectionProps = Readonly<{
  place: ArrangedPlace;
  busy: boolean;
  onMove: (move: Move) => void;
  onShow: (change: Change) => void;
}>;

function PlaceSection({ place, busy, onMove, onShow }: PlaceSectionProps) {
  const last = place.modules.length - 1;
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{place.label}</Section.Title>
      </Section.Header>
      <ListRow.Group>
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
      </ListRow.Group>
    </Section.Root>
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
    <ListRow.Line>
      <ListRow.Leading>
        <ModuleIcon src={useInstalledIcon(module.id)} size={ICON_SIZE} />
      </ListRow.Leading>
      <Box style={module.shown ? null : s.hidden}>
        <ListRow.Label lines={1}>{module.name}</ListRow.Label>
      </Box>
      <ListRow.Trailing>
        <MoveButtons name={module.name} first={first} last={last} onMove={onMove} />
        <Switch
          checked={module.shown}
          disabled={busy}
          label={t('admin.modulePlaces.show', { name: module.name })}
          onCheckedChange={onShow}
        />
      </ListRow.Trailing>
    </ListRow.Line>
  );
}
