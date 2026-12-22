import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/module-sdk';
import { Box, Button, Field, Row, SegmentGroup, Text } from '@kromatv/ui/kit';
import {
  FREE_TARGETS,
  type FreeTarget,
  needsEpisode,
  needsSeason,
  queryPreview,
} from './free-search-target';
import type { FreeSearchRunner } from './use-free-search.hook';

const NUMBER_W = 88;

const TARGET_LABEL = {
  movie: 'requests.targetMovie',
  season: 'requests.targetSeason',
  episode: 'requests.targetEpisode',
} as const satisfies Record<FreeTarget, MessageKey>;

interface FreeSearchProps {
  search: FreeSearchRunner;
}

/** What is being hunted: a film, a season or an episode. */
export function FreeTargetSwitch({ search }: Readonly<FreeSearchProps>) {
  const t = useT();
  return (
    <SegmentGroup.Root
      value={search.asked.target}
      onValueChange={search.pickTarget}
      label={t('requests.freeTarget')}
    >
      {FREE_TARGETS.map((target) => (
        <SegmentGroup.Item key={target} value={target}>
          <SegmentGroup.Label>{t(TARGET_LABEL[target])}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

function NumberBox({
  label,
  value,
  onChange,
  onSubmit,
}: Readonly<{
  label: string;
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
}>) {
  return (
    <Box w={NUMBER_W}>
      <Field.Root label={label} value={value} onValueChange={onChange}>
        <Field.Input type="number" onSubmit={onSubmit} placeholder="1" />
      </Field.Root>
    </Box>
  );
}

function QueryField({ search }: Readonly<FreeSearchProps>) {
  const t = useT();
  return (
    <Box flex minW={200}>
      <Field.Root
        label={t('requests.freeSearchLabel')}
        hideLabel
        value={search.asked.query}
        onValueChange={(query) => search.edit({ query })}
      >
        <Field.Input
          icon="search"
          onSubmit={search.run}
          placeholder={t('requests.freeSearchPlaceholder')}
        />
      </Field.Root>
    </Box>
  );
}

function UnitFields({ search }: Readonly<FreeSearchProps>) {
  const t = useT();
  const { target, season, episode } = search.asked;
  return (
    <>
      {needsSeason(target) ? (
        <NumberBox
          label={t('requests.colSeasonShort')}
          value={season}
          onChange={(next) => search.edit({ season: next })}
          onSubmit={search.run}
        />
      ) : null}
      {needsEpisode(target) ? (
        <NumberBox
          label={t('requests.colEpisodeShort')}
          value={episode}
          onChange={(next) => search.edit({ episode: next })}
          onSubmit={search.run}
        />
      ) : null}
    </>
  );
}

/** The words, the numbers the target needs, and under them what the indexers
 *  will be asked. */
export function FreeSearchForm({ search }: Readonly<FreeSearchProps>) {
  const t = useT();
  const query = queryPreview(search.asked);
  return (
    <Box gap={6}>
      <Row wrap gap={8} align="flex-end">
        <QueryField search={search} />
        <UnitFields search={search} />
        <Button
          size="sm"
          icon="search"
          label={t('requests.searchNow')}
          onPress={search.run}
          loading={search.busy}
          disabled={!search.ready}
        />
      </Row>
      {query ? (
        <Text variant="meta" color="textDim">
          {t('requests.freeSearchWillAsk', { query })}
        </Text>
      ) : null}
    </Box>
  );
}
