import type { ManualReleaseView } from '@kromatv/module-acquisition/schemas';
import { useFormat, useT } from '@kromatv/module-sdk';
import {
  Box,
  Button,
  type ColorValue,
  Field,
  Focusable,
  Icon,
  Row,
  sv,
  Text,
} from '@kromatv/ui/kit';
import type { CSSProperties } from 'react';
import { protocolLabel } from './protocol';
import type { IndexerSearch } from './use-indexer-search.hook';

const RESULT_LIST: CSSProperties = {
  marginTop: 8,
  maxHeight: 176,
  overflowY: 'auto',
  borderRadius: 'var(--radius-xl)',
  border: '1px solid color-mix(in srgb, var(--kroma-tint) 7%, transparent)',
  background: 'var(--kroma-bg)',
};

const resultRow = sv({
  base: {
    row: true,
    align: 'center',
    w: '100%',
    gap: 12,
    px: 12,
    py: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'tint/4',
    ':hover': { bg: 'tint/3' },
  },
  variants: {
    last: { true: { borderBottomWidth: 0 } },
  },
  defaults: { last: false },
});

type OnPick = (release: ManualReleaseView) => void;

/** A free-text sweep of the indexers, and the releases it found to pick from. */
export function SearchPanel({
  search,
  onPick,
}: Readonly<{ search: IndexerSearch; onPick: OnPick }>) {
  return (
    <Box>
      <SearchBar search={search} />
      {search.searchErr ? (
        <Text variant="meta" color="accentText" mt={6}>
          {search.searchErr}
        </Text>
      ) : null}
      {search.results ? <Results releases={search.results} onPick={onPick} /> : null}
    </Box>
  );
}

function SearchBar({ search }: Readonly<{ search: IndexerSearch }>) {
  const t = useT();
  const { query, setQuery, searching, onSearch } = search;
  return (
    <Box row gap={8}>
      <Field.Root label={t('manual.search')} hideLabel flex value={query} onValueChange={setQuery}>
        <Field.Input
          icon="search"
          onSubmit={onSearch}
          placeholder={t('manual.searchPlaceholder')}
        />
      </Field.Root>
      <Button
        variant="primary"
        size="sm"
        label={t('manual.search')}
        onPress={onSearch}
        disabled={!query.trim()}
        loading={searching}
      />
    </Box>
  );
}

function Results({
  releases,
  onPick,
}: Readonly<{ releases: readonly ManualReleaseView[]; onPick: OnPick }>) {
  const last = releases.at(-1);
  return (
    <div style={RESULT_LIST} data-focus-ring-inset="">
      {last ? null : <NothingFound />}
      {releases.map((release) => (
        <Focusable
          key={`${release.indexerName}-${release.guid}`}
          sv={resultRow}
          vars={{ last: release === last }}
          label={release.title}
          onPress={() => onPick(release)}
        >
          <Release release={release} />
          <Box shrink={0}>
            <Icon name="download" size={15} thickness={2.2} color="accent" />
          </Box>
        </Focusable>
      ))}
    </div>
  );
}

function NothingFound() {
  const t = useT();
  return (
    <Box px={12} py={16}>
      <Text variant="meta" color="textDim" textAlign="center">
        {t('manual.noResults')}
      </Text>
    </Box>
  );
}

function Release({ release }: Readonly<{ release: ManualReleaseView }>) {
  const t = useT();
  const fmt = useFormat();
  const { indexerName, protocol, sizeBytes, seeders, detailsUrl } = release;
  const origin = [indexerName, protocolLabel(t, protocol)].filter(Boolean).join(' · ');
  return (
    <Box minW={0} flex>
      <Text variant="meta" lines={1}>
        {release.title}
      </Text>
      <Row wrap gapX={10} mt={2}>
        <Fact color="textDim" text={origin} />
        <Fact color="info" text={release.resolution} />
        <Fact color="hdr" text={release.codec} />
        <Fact color="textDim" text={sizeBytes === null ? null : fmt.bytes(sizeBytes)} />
        <Fact
          color="success"
          text={seeders === null ? null : t('requests.seedersN', { n: String(seeders) })}
        />
        <Fact color="text/30" text={detailsUrl ? `· ${t('downloads.hasTrackerPage')}` : null} />
      </Row>
    </Box>
  );
}

function Fact({ color, text }: Readonly<{ color: ColorValue; text: string | null }>) {
  return text ? (
    <Text variant="meta" color={color}>
      {text}
    </Text>
  ) : null;
}
