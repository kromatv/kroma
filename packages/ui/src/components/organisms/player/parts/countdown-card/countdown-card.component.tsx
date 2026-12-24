import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import type { IconName } from '#ui/components/atoms/icon';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import { activeTheme, scaledRadius, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusRegion, FocusScope, useLockFocusBehind } from '#ui/lib/focus/focus-scope.component';
import { CompactHead, PictureHead } from './countdown-head.component';

export interface CountdownCardAction {
  label: string;
  icon?: IconName;
  onPress: () => void;
  /** The remote landed on this button. */
  onFocus?: () => void;
}

export interface CountdownCardProps {
  art?: string | null;
  eyebrow: string;
  title: string;
  subtitle?: string;
  secondsLeft: number | null;
  total: number;
  scale: number;
  secondary: CountdownCardAction;
  primary: CountdownCardAction;
  announce?: boolean;
  /** Whether the card holds the remote: it opens on `primary` and the chrome
   *  behind it waits, as behind a dialog. Default true. */
  active?: boolean;
  /** Drops the picture and sets the ring beside the words, for a stage too
   *  short for the full card. Default false. */
  compact?: boolean;
}

const CARD = { width: 392, button: 'sm' } as const;
const TV_CARD = { width: 460, button: 'tv' } as const;

const useCard = () => (useEntryDefaults().size === 'tv' ? TV_CARD : CARD);

const SECONDARY_FOCUS = { focus: { bg: 'tint/16' } } as const;
const PRIMARY_FOCUS = { focus: { bg: 'accentHover' } } as const;

const sDefinition = styles({
  card: { maxW: '100%', borderWidth: 1, border: 'white/12', bg: 'playerSurface/90' },
  actions: { row: true },
  primary: { flex: 1 },
});

const FULL = { Head: PictureHead, pad: 20, gap: 12 };
const COMPACT = { Head: CompactHead, pad: 14, gap: 10 };

/** The player's bottom-right card: artwork with a draining ring, a title, and
 * two buttons the remote walks like any other. Compact, it keeps the ring and
 * the words on one line and leaves the artwork out. */
export function CountdownCard({
  secondary,
  primary,
  scale,
  announce = false,
  active = true,
  compact = false,
  ...head
}: Readonly<CountdownCardProps>) {
  useLockFocusBehind(active);
  const s = useStyles(sDefinition);
  const scope = useStyleScope();
  const px = scaler(scale);
  const { width } = useCard();
  const radiusOf = (size: 'lg' | '2xl') => scaledRadius(size, scale, activeTheme(scope.theme));
  const layout = compact ? COMPACT : FULL;
  return (
    <Box
      w={px(width)}
      radius={radiusOf('2xl')}
      p={px(layout.pad)}
      style={s.card}
      accessibilityLiveRegion={announce ? 'polite' : undefined}
    >
      <layout.Head {...head} px={px} radius={radiusOf('lg')} />
      <Actions secondary={secondary} primary={primary} active={active} gap={px(layout.gap)} />
    </Box>
  );
}

function Actions({
  secondary,
  primary,
  active,
  gap,
}: Readonly<Pick<CountdownCardProps, 'secondary' | 'primary'> & { active: boolean; gap: number }>) {
  const s = useStyles(sDefinition);
  const { button: size } = useCard();
  return (
    <FocusScope bridge={false} active={active} entryKey={active ? 'up' : 'down'}>
      <FocusRegion style={[s.actions, { gap, marginTop: gap }]}>
        <Button variant="ghost" size={size} states={SECONDARY_FOCUS} {...secondary} />
        <Button
          variant="primary"
          size={size}
          autoFocus
          states={PRIMARY_FOCUS}
          style={s.primary}
          {...primary}
        />
      </FocusRegion>
    </FocusScope>
  );
}
