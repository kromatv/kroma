import type { DiscoveredTv } from '@kromatv/core';
import { type HandoffPicker, useHandoffPicker, useNearbyTvs } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, NearbyTvList, Spinner, Text } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { CheckPrompt } from './check-prompt.component';

const SETTLE_MS = 4000;

interface FoundProps {
  picker: HandoffPicker;
  connecting: DiscoveredTv | null;
  settled: boolean;
}

/** The televisions waiting on this network, one tap each, found by the server
 *  and by the device's own browser where the shell has one. */
export function NearbyTvs() {
  const { client, lan, feedback } = useAppPlatform();
  const { devices, connecting, connect } = useNearbyTvs({ client, lan });
  const picker = useHandoffPicker({ devices, connect, onSettled: feedback });
  const settled = useSettled(SETTLE_MS);

  return (
    <Box flex w="100%" gap={8}>
      <Found picker={picker} connecting={connecting} settled={settled} />
    </Box>
  );
}

function useSettled(afterMs: number): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(true);
    }, afterMs);
    return () => clearTimeout(timer);
  }, [afterMs]);
  return settled;
}

function Found({ picker, connecting, settled }: Readonly<FoundProps>) {
  const t = useT();
  const { rows, asking, outcomeFor, start, grant, stopAsking } = picker;

  if (asking) {
    return <CheckPrompt device={asking} onGrant={grant} onCancel={stopAsking} />;
  }
  if (rows.length === 0) {
    return <NothingYet settled={settled} />;
  }
  return (
    <>
      <NearbyTvList
        devices={rows}
        connectingHandle={connecting?.handle}
        outcomeFor={outcomeFor}
        onSelect={start}
        t={t}
      />
      <Box row center gap={8} py={16}>
        <Spinner size={14} thickness={2} />
        <Text variant="meta" color="textMuted">
          {t('handoff.nearbySearching')}
        </Text>
      </Box>
    </>
  );
}

function NothingYet({ settled }: Readonly<{ settled: boolean }>) {
  const t = useT();
  if (!settled) {
    return (
      <EmptyState.Root size="sm" icon="device-tv">
        <EmptyState.Title>{t('handoff.nearbySearching')}</EmptyState.Title>
        <EmptyState.Actions>
          <Spinner size={18} thickness={2} />
        </EmptyState.Actions>
      </EmptyState.Root>
    );
  }
  return (
    <EmptyState.Root size="sm" icon="device-tv">
      <EmptyState.Title>{t('handoff.nearbyEmpty')}</EmptyState.Title>
      <EmptyState.Hint>{t('handoff.nearbyEmptyHint')}</EmptyState.Hint>
    </EmptyState.Root>
  );
}
