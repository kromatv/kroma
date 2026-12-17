import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import type { IconName } from '#ui/components/atoms/icon';
import { Img } from '#ui/components/atoms/img';
import { clamp01 } from '#ui/components/atoms/progress';
import { ProgressRing } from '#ui/components/atoms/progress-ring';
import { Text } from '#ui/components/atoms/text';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import {
  activeTheme,
  type StyleScope,
  scaledRadius,
  sharedStyle,
  styles,
  useStyleScope,
} from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { type Radius, typeSpec as textRoles, fontSizes as textSizes } from '#ui/core/tokens';
import { gradient } from '#ui/lib/style/css';
import { FocusRegion, FocusScope, useLockFocusBehind } from '#ui/lib/focus/focus-scope.component';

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

type Px = (value: number) => number;

interface RingSize {
  ring: number;
  thickness: number;
  disc: number;
  digits: number;
}

const CARD_WIDTH = 392;
const FULL_RING: RingSize = { ring: 54, thickness: 6, disc: 42, digits: 19 };
const COMPACT_RING: RingSize = { ring: 36, thickness: 4, disc: 28, digits: 14 };

const ART_FILL = 'linear-gradient(135deg, rgba(244,182,66,0.16), rgba(20,18,22,0.96))';
const VIGNETTE = 'radial-gradient(120% 120% at 50% 25%, transparent, rgba(0,0,0,0.5))';

const SECONDARY_FOCUS = { focus: { bg: 'tint/16' } } as const;
const PRIMARY_FOCUS = { focus: { bg: 'accentHover' } } as const;

const sizeOf = (fontSize: number, scope: StyleScope) =>
  sharedStyle(`countdown-card:size:${fontSize}`, { fontSize }, scope);

function CountdownRing({
  secondsLeft,
  total,
  size,
  px,
}: Readonly<{ secondsLeft: number; total: number; size: RingSize; px: Px }>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  return (
    <Box w={px(size.ring)} h={px(size.ring)} center>
      <Box absolute>
        <ProgressRing
          value={total > 0 ? clamp01(secondsLeft / total) : 0}
          size={px(size.ring)}
          thickness={px(size.thickness)}
          track="rgba(255, 255, 255, 0.14)"
          fill="accent"
        />
      </Box>
      <Box w={px(size.disc)} h={px(size.disc)} center radius="circle" bg="playerSurface">
        <Text style={[s.countdown, sizeOf(px(size.digits), scope)]}>{String(secondsLeft)}</Text>
      </Box>
    </Box>
  );
}

function Words({
  eyebrow,
  title,
  subtitle,
}: Readonly<Pick<CountdownCardProps, 'eyebrow' | 'title' | 'subtitle'>>) {
  const s = useStyles(sDefinition);
  return (
    <>
      <Text style={s.eyebrow} color="text/50">
        {eyebrow}
      </Text>
      <Text lines={1} style={s.title}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={s.subtitle} color="accentText">
          {subtitle}
        </Text>
      ) : null}
    </>
  );
}

type HeadProps = Readonly<
  Pick<CountdownCardProps, 'art' | 'eyebrow' | 'title' | 'subtitle' | 'secondsLeft' | 'total'> & {
    px: Px;
    radius: Radius;
  }
>;

function PictureHead({ art, secondsLeft, total, px, radius, ...words }: HeadProps) {
  const s = useStyles(sDefinition);
  return (
    <>
      <Box h={px(150)} mb={px(16)} radius={radius} overflow="hidden">
        <Img src={art ?? null} background={ART_FILL} fill />
        <Box fill style={[s.vignette, gradient(VIGNETTE)]} />
        {secondsLeft == null ? null : (
          <Box absolute start={px(14)} bottom={px(14)}>
            <CountdownRing secondsLeft={secondsLeft} total={total} size={FULL_RING} px={px} />
          </Box>
        )}
      </Box>
      <Words {...words} />
    </>
  );
}

function CompactHead({ secondsLeft, total, px, ...words }: HeadProps) {
  return (
    <Box row align="center" gap={px(12)}>
      {secondsLeft == null ? null : (
        <CountdownRing secondsLeft={secondsLeft} total={total} size={COMPACT_RING} px={px} />
      )}
      <Box flex minW={0}>
        <Words eyebrow={words.eyebrow} title={words.title} subtitle={words.subtitle} />
      </Box>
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
  return (
    <FocusScope bridge={false} active={active} entryKey={active ? 'up' : 'down'}>
      <FocusRegion style={[s.actions, { gap, marginTop: gap }]}>
        <Button variant="ghost" size="sm" states={SECONDARY_FOCUS} {...secondary} />
        <Button
          variant="primary"
          size="sm"
          autoFocus
          states={PRIMARY_FOCUS}
          style={s.primary}
          {...primary}
        />
      </FocusRegion>
    </FocusScope>
  );
}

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
  const radiusOf = (size: 'lg' | '2xl') => scaledRadius(size, scale, activeTheme(scope.theme));
  const layout = compact ? COMPACT : FULL;
  return (
    <Box
      w={px(CARD_WIDTH)}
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

const FULL = { Head: PictureHead, pad: 20, gap: 12 };
const COMPACT = { Head: CompactHead, pad: 14, gap: 10 };

const sDefinition = styles({
  card: { maxW: '100%', borderWidth: 1, border: 'white/12', bg: 'playerSurface/90' },
  vignette: { pointerEvents: 'none' },
  actions: { row: true },
  primary: { flex: 1 },
  countdown: {
    font: 'ui',
    fontWeight: '700',
    color: 'white',
    fontVariant: ['tabular-nums'],
  },
  eyebrow: {
    font: 'ui',
    fontSize: textRoles.overline.size,
    fontWeight: '700',
    letterSpacing: 1.76,
    textTransform: 'uppercase',
  },
  title: {
    mt: 4,
    font: 'display',
    fontSize: textSizes.controlTitle,
    lineHeight: 23,
    fontWeight: '700',
  },
  subtitle: { mt: 3, font: 'ui', fontSize: textRoles.meta.size, fontWeight: '600' },
});
