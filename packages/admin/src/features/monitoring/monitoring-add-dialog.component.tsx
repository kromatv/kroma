import type { TitleRef } from '@kromatv/client/monitoring';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Button, Callout, Dialog, Field, ListRow, Spinner, Text } from '@kromatv/ui/kit';
import { useMemo, useState } from 'react';
import { SegmentBar } from '#admin/shared/console/choice-bar.component';
import {
  AddOptions,
  type AddSettings,
} from '#admin/features/monitoring/monitoring-add-options.component';
import {
  CandidateRow,
  type CandidateSource,
  NothingShown,
} from '#admin/features/monitoring/monitoring-candidate-row.component';
import type { MonitorCandidate } from '#admin/features/monitoring/monitoring-model';
import { useDiscoverSearch } from '#admin/shared/titles/use-discover-search.hook';
import {
  candidateKey,
  useLibraryCandidates,
  useMonitorTitles,
} from '#admin/features/monitoring/use-monitor-titles.hook';
import { type Picked, usePicked } from '#admin/features/monitoring/use-picked.hook';

const SHOWN = 150;

const SOURCES: readonly CandidateSource[] = ['library', 'tmdb'];

const SOURCE_LABEL: Readonly<Record<CandidateSource, MessageKey>> = {
  library: 'monitoring.addLibrary',
  tmdb: 'monitoring.addExternal',
};

const FRESH: AddSettings = {
  preset: 'all',
  monitorSpecials: false,
  minAvailability: 'released',
  searchNow: false,
};

interface DialogProps {
  open: boolean;
  monitored: readonly TitleRef[];
  onClose: () => void;
  onDone: (message: string) => void;
}

function useCandidates({ open, monitored }: Pick<DialogProps, 'open' | 'monitored'>) {
  const [source, setSource] = useState<CandidateSource>('library');
  const [needle, setNeedle] = useState('');
  const fromLibrary = source === 'library';
  const library = useLibraryCandidates({ enabled: open && fromLibrary, monitored, needle });
  const discovered = useDiscoverSearch({
    needle,
    enabled: open && !fromLibrary,
    failed: 'monitoring.addExternalFailed',
  });
  const taken = useMemo(() => new Set(monitored.map(candidateKey)), [monitored]);
  const found = (discovered.results ?? []).filter((entry) => !taken.has(candidateKey(entry)));
  const shown: MonitorCandidate[] = fromLibrary ? library.matching.slice(0, SHOWN) : found;
  const pickSource = (next: CandidateSource) => {
    setSource(next);
    setNeedle('');
  };
  return { source, pickSource, needle, setNeedle, library, discovered, shown };
}

type Candidates = ReturnType<typeof useCandidates>;

function CandidateSearch({ found }: Readonly<{ found: Candidates }>) {
  const t = useT();
  const fromLibrary = found.source === 'library';
  return (
    <Field.Root
      label={fromLibrary ? t('monitoring.addSearch') : t('monitoring.addExternal')}
      hideLabel
      value={found.needle}
      onValueChange={found.setNeedle}
    >
      <Field.Input
        icon="search"
        placeholder={t(
          fromLibrary ? 'monitoring.addSearchPlaceholder' : 'monitoring.addExternalPlaceholder',
        )}
        trailing={found.discovered.busy ? <Spinner size={16} /> : null}
      />
    </Field.Root>
  );
}

function AddNotices({ error, refused }: Readonly<{ error: string | null; refused: string[] }>) {
  const t = useT();
  return (
    <>
      {error ? (
        <Callout.Root tone="danger">
          <Callout.Title>{error}</Callout.Title>
        </Callout.Root>
      ) : null}
      {refused.length > 0 ? (
        <Callout.Root tone="accent" icon="alert-triangle">
          <Callout.Title>{t('monitoring.bulkFailed', { count: refused.length })}</Callout.Title>
          <Callout.Detail>{refused.join('\n')}</Callout.Detail>
        </Callout.Root>
      ) : null}
    </>
  );
}

interface ListProps {
  found: Candidates;
  pick: Picked<MonitorCandidate>;
}

function CandidateList({ found, pick }: Readonly<ListProps>) {
  const fromLibrary = found.source === 'library';
  if (found.shown.length === 0) {
    return (
      <NothingShown
        source={found.source}
        loading={fromLibrary ? found.library.loading : found.discovered.busy}
        searched={found.needle.trim().length > 0}
        offers={found.library.offers}
        answered={found.discovered.results !== null}
      />
    );
  }
  return (
    <ListRow.Group>
      {found.shown.map((candidate) => (
        <CandidateRow
          key={candidateKey(candidate)}
          candidate={candidate}
          picked={pick.picked.has(candidateKey(candidate))}
          onToggle={() => pick.toggle(candidate)}
        />
      ))}
    </ListRow.Group>
  );
}

function MoreNote({ found }: Readonly<{ found: Candidates }>) {
  const t = useT();
  const more = found.library.matching.length - found.shown.length;
  if (found.source !== 'library' || more <= 0) {
    return null;
  }
  return (
    <Text variant="meta" color="textDim">
      {t('monitoring.addMore', { count: more })}
    </Text>
  );
}

interface FooterProps {
  count: number;
  busy: boolean;
  onClose: () => void;
  onMonitor: () => void;
}

function AddFooter({ count, busy, onClose, onMonitor }: Readonly<FooterProps>) {
  const t = useT();
  return (
    <Dialog.Footer>
      <Dialog.Actions>
        <Button variant="ghost" label={t('common.close')} onPress={onClose} />
        <Button
          icon="radar"
          label={t('monitoring.addConfirm', { count })}
          onPress={onMonitor}
          loading={busy}
          disabled={count === 0}
        />
      </Dialog.Actions>
    </Dialog.Footer>
  );
}

function useAddDialog({ open, monitored, onClose, onDone }: DialogProps) {
  const found = useCandidates({ open, monitored });
  const pick = usePicked<MonitorCandidate>(candidateKey);
  const [settings, setSettings] = useState<AddSettings>(FRESH);
  const run = useMonitorTitles({ onMonitored: pick.clear, onDone });
  const close = () => {
    pick.clear();
    found.setNeedle('');
    run.reset();
    onClose();
  };
  return { found, pick, settings, setSettings, run, close };
}

type AddDialog = ReturnType<typeof useAddDialog>;

function AddPanel({ dialog, chosen }: Readonly<{ dialog: AddDialog; chosen: MonitorCandidate[] }>) {
  const t = useT();
  const { found, pick, run } = dialog;
  return (
    <Dialog.Panel>
      <Box gap={14}>
        <SegmentBar
          label={t('monitoring.addTitle')}
          value={found.source}
          options={SOURCES}
          labels={SOURCE_LABEL}
          onChange={found.pickSource}
        />
        <CandidateSearch found={found} />
        <AddNotices error={run.error ?? found.discovered.error} refused={run.refused} />
        <CandidateList found={found} pick={pick} />
        <MoreNote found={found} />
        <AddOptions
          settings={dialog.settings}
          shows={chosen.some((entry) => entry.kind === 'show')}
          films={chosen.some((entry) => entry.kind === 'movie')}
          onChange={dialog.setSettings}
        />
      </Box>
    </Dialog.Panel>
  );
}

export function MonitorTitlesDialog(props: Readonly<DialogProps>) {
  const t = useT();
  const dialog = useAddDialog(props);
  const chosen = [...dialog.pick.picked.values()];
  return (
    <Dialog.Root
      open={props.open}
      onClose={dialog.close}
      width="lg"
      title={t('monitoring.addTitle')}
    >
      <Dialog.Header>
        <Text variant="title" accessibilityRole="header">
          {t('monitoring.addTitle')}
        </Text>
      </Dialog.Header>
      <AddPanel dialog={dialog} chosen={chosen} />
      <AddFooter
        count={dialog.pick.picked.size}
        busy={dialog.run.busy}
        onClose={dialog.close}
        onMonitor={() => dialog.run.monitor(chosen, dialog.settings)}
      />
    </Dialog.Root>
  );
}
