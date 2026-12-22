import type { LedgerEpisode, LedgerSeason } from '@kromatv/client/requests';
import { useT } from '@kromatv/module-sdk';
import { Chip, type ChipProps, Row, Select } from '@kromatv/ui/kit';
import {
  type CoverageDraft,
  type SeasonCoverage,
  seasonCoverage,
  toggleSeason,
} from './coverage-draft';
import { seasonDot } from './request-ledger-state';

const MAX_CHIPS = 8;

const COVERAGE_DOT = { all: 'success', some: 'accent', none: 'textDim' } as const satisfies Record<
  SeasonCoverage,
  string
>;

function useSeasonLabel() {
  const t = useT();
  return (season: LedgerSeason) =>
    `${t('content.seasonShort', { number: season.season })} · ${season.onDisk}/${season.episodeCount}`;
}

interface SeasonChipsProps {
  seasons: LedgerSeason[];
  chipOf: (season: LedgerSeason) => Pick<ChipProps, 'dot' | 'active' | 'onPress'>;
}

function SeasonChips({ seasons, chipOf }: Readonly<SeasonChipsProps>) {
  const label = useSeasonLabel();
  return (
    <Row wrap gap={8}>
      {seasons.map((season) => (
        <Chip key={season.season} label={label(season)} {...chipOf(season)} />
      ))}
    </Row>
  );
}

interface SeasonPickerProps {
  seasons: LedgerSeason[];
  season: number | null;
  onSeason: (season: number) => void;
}

function SeasonSelect({ seasons, season, onSeason }: Readonly<SeasonPickerProps>) {
  const t = useT();
  const label = useSeasonLabel();
  return (
    <Select.Root
      value={season === null ? undefined : String(season)}
      onValueChange={(next) => onSeason(Number(next))}
      label={t('requests.colSeasonShort')}
      placeholder={t('requests.colSeasonShort')}
    >
      <Select.Trigger>
        <Select.Value />
      </Select.Trigger>
      {seasons.map((one) => (
        <Select.Item key={one.season} value={String(one.season)} label={label(one)} />
      ))}
    </Select.Root>
  );
}

/** The season to look at: chips while they fit on a line or two, a select for
 *  a long show. */
export function SeasonPicker({ seasons, season, onSeason }: Readonly<SeasonPickerProps>) {
  if (seasons.length > MAX_CHIPS) {
    return <SeasonSelect seasons={seasons} season={season} onSeason={onSeason} />;
  }
  return (
    <SeasonChips
      seasons={seasons}
      chipOf={(one) => ({
        dot: seasonDot(one),
        active: one.season === season,
        onPress: () => onSeason(one.season),
      })}
    />
  );
}

/** The seasons a request covers: a press takes a whole season, or drops it.
 *  `episodes` are those of the open season, the only one whose rows are known. */
export function CoveragePicker({
  seasons,
  season,
  episodes,
  draft,
  onChange,
}: Readonly<{
  seasons: LedgerSeason[];
  season: number | null;
  episodes: LedgerEpisode[] | null;
  draft: CoverageDraft;
  onChange: (next: CoverageDraft) => void;
}>) {
  return (
    <SeasonChips
      seasons={seasons}
      chipOf={({ season: one }) => {
        const covered = seasonCoverage(draft, one, one === season ? episodes : null);
        return {
          dot: COVERAGE_DOT[covered],
          active: covered !== 'none',
          onPress: () => onChange(toggleSeason(draft, one, covered !== 'all')),
        };
      }}
    />
  );
}
