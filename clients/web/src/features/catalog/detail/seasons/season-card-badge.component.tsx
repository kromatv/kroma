import { RequestStatusChip } from '@kromatv/admin';
import { activeTheme, Box, color, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { IconPlus } from '@tabler/icons-react';
import type { SeasonCardTone } from '#web/features/catalog/detail/seasons/season-card';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';

type AskTone = Exclude<SeasonCardTone, 'locked'>;

const FACE = {
  normal: { idle: 'accent/12', ink: 'accentInk' },
  partial: { idle: 'accent/15', ink: 'black' },
} as const;

function AskFace({ tone, hovered }: Readonly<{ tone: AskTone; hovered: boolean }>) {
  const scope = useStyleScope();
  useThemeVersion();
  const { idle, ink } = FACE[tone];
  return (
    <Box w={28} h={28} shrink={0} center radius="circle" bg={hovered ? 'accent' : idle}>
      <IconPlus
        size={16}
        stroke={2.6}
        color={color(hovered ? ink : 'accent', activeTheme(scope.theme))}
      />
    </Box>
  );
}

/** The end of a season's card: the plus that asks for it, or where the season
 * is. A face, since the whole card is the control. */
export function SeasonCardBadge({
  season,
  tone,
  hovered,
}: Readonly<{ season: TitleSeason; tone: SeasonCardTone; hovered: boolean }>) {
  if (season.available || season.requested) {
    return <RequestStatusChip status={season.available ? 'available' : 'pending'} variant="card" />;
  }
  return tone === 'locked' ? null : <AskFace tone={tone} hovered={hovered} />;
}
