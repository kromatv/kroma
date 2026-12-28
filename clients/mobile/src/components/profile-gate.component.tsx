import { AddTile, Box, Grid, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type LayoutChangeEvent, ScrollView, useWindowDimensions } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import type { ProfilePointer } from '#mobile/lib/storage';
import { TILE_GAP, type TileGrid, tileGrid } from '#mobile/lib/tile-grid';
import { spacing } from '#mobile/lib/theme';
import { OnboardingBox, OnboardingTitle } from './onboarding-screen.component';
import { RemovableProfile, RemoveProfileDialog } from './removable-profile.component';
import { ErrorBanner } from './ui';

export type GateTile = {
  key: string;
  profile: ProfilePointer;
  name: string;
  caption?: string | null;
  avatarUri: string | null;
  busy?: boolean;
  offline?: boolean;
  unavailable?: boolean;
  locked?: boolean;
  kids?: boolean;
  onPress: () => void;
};

interface GateGrid extends TileGrid {
  onLayout: (event: LayoutChangeEvent) => void;
}

function useGateGrid(count: number): GateGrid {
  const guess = useWindowDimensions().width - 2 * spacing.lg;
  const [measured, setMeasured] = useState(0);
  return {
    ...tileGrid(measured > 0 ? measured : guess, count),
    onLayout: (event) => setMeasured(Math.round(event.nativeEvent.layout.width)),
  };
}

export function ProfileGate({
  tiles,
  disabled,
  error,
  onAdd,
  onAddKids,
  onRemove,
}: Readonly<{
  tiles: GateTile[];
  disabled: boolean;
  error: string | null;
  onAdd(): void;
  onAddKids?: () => void;
  onRemove(profile: ProfilePointer): void;
}>) {
  const t = useT();
  const [leaving, setLeaving] = useState<GateTile | null>(null);
  const grid = useGateGrid(tiles.length + (onAddKids ? 2 : 1));
  return (
    <OnboardingBox>
      <OnboardingTitle title={t('auth.whoWatching')} />
      <ScrollView contentContainerStyle={s.content} style={s.scroll} onLayout={grid.onLayout}>
        <Box style={[s.grid, { width: grid.width }]}>
          <Grid columns={grid.columns} width={grid.width} gap={TILE_GAP}>
            {tiles.map((tile) => (
              <RemovableProfile
                key={tile.key}
                tile={tile}
                disabled={disabled}
                onRemove={() => setLeaving(tile)}
              />
            ))}
            <AddTile size="md" label={t('profiles.add')} onPress={onAdd} />
            {onAddKids ? (
              <AddTile size="md" label={t('admin.addKids')} onPress={onAddKids} />
            ) : null}
          </Grid>
        </Box>
      </ScrollView>
      <ErrorBanner message={error} />
      {leaving ? (
        <RemoveProfileDialog
          tile={leaving}
          onClose={() => setLeaving(null)}
          onConfirm={() => {
            setLeaving(null);
            onRemove(leaving.profile);
          }}
        />
      ) : null}
    </OnboardingBox>
  );
}

const s = styles({
  scroll: { grow: 0 },
  content: { pt: spacing.md, pb: spacing.sm },
  grid: { self: 'center' },
});
