// The "Who's watching?" gate: brand lockup, headline and the wrapping grid of
// profile tiles. Presentation only; every tile's action arrives prebuilt from
// the sign-in screen.

import { AddTile, styles, useStyles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';
import { OnboardingBox, OnboardingTitle } from './onboarding-screen.component';
import { ProfileTile } from './onboarding.component';
import { ErrorBanner } from './ui';

export type GateTile = {
  key: string;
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

export function ProfileGate({
  tiles,
  disabled,
  error,
  onAdd,
  onAddKids,
}: Readonly<{
  tiles: GateTile[];
  disabled: boolean;
  error: string | null;
  onAdd(): void;
  onAddKids?: () => void;
}>) {
  const s = useStyles(sDefinition);

  const t = useT();
  return (
    <OnboardingBox>
      <OnboardingTitle title={t('auth.whoWatching')} />
      <ScrollView contentContainerStyle={s.grid} style={s.scroll}>
        {tiles.map((tile) => (
          <ProfileTile
            key={tile.key}
            name={tile.name}
            caption={tile.caption}
            avatarUri={tile.avatarUri}
            busy={tile.busy}
            disabled={disabled}
            offline={tile.offline}
            unavailable={tile.unavailable}
            locked={tile.locked}
            kids={tile.kids}
            onPress={tile.onPress}
          />
        ))}
        <AddTile size="md" label={t('profiles.add')} onPress={onAdd} />
        {onAddKids ? <AddTile size="md" label={t('admin.addKids')} onPress={onAddKids} /> : null}
      </ScrollView>
      <ErrorBanner message={error} />
    </OnboardingBox>
  );
}

const sDefinition = styles({
  scroll: { grow: 0 },
  grid: {
    row: true,
    wrap: true,
    justify: 'center',
    gap: spacing.lg,
    pt: spacing.md,
    pb: spacing.sm,
  },
});
