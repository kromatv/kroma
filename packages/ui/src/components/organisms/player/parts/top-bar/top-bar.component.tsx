import { memo, type ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { BackButton } from '#ui/components/molecules/back-button';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import {
  barButton,
  scaler,
  sideGutter,
  TOP_BAR_PADDING,
} from '#ui/components/organisms/player/lib/metrics';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { gradient } from '#ui/lib/style/css';
import { NO_OUTLINE } from '#ui/lib/field/field-shell';
import { useT } from '#ui/services/i18n';

/**
 * Player top chrome (§ top chrome): a gradient bar holding the round back
 * button, the title + subtitle, and an optional warning pill on the right (a
 * transcode / unsupported-codec notice, say). Rendered over the video, so the
 * bar itself is click-through and only the back button captures the pointer.
 */
export interface TopBarProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Pre-translated warning, or nothing to hide the pill. */
  warn?: ReactNode;
  onBack: () => void;
  /** The navigator's focus landed on the back button. */
  onBackFocus?: () => void;
  /** The navigator's focus left the back button. */
  onBackBlur?: () => void;
  /** Host-supplied controls for the right edge (the web's "play on TV"). The
   * TV passes none: it is the screen things are cast TO. */
  actions?: ReactNode;
  /** The chrome's scale (see ../lib/metrics). */
  scale?: number;
}

const SCRIM = 'linear-gradient(180deg, rgba(0,0,0,0.65), transparent)';

/** Memoized: its props never change on a playback tick, so the bar skips the
 * ~4 Hz timeupdate re-renders of the surrounding chrome. */
export const TopBar = memo(function TopBar(props: Readonly<TopBarProps>) {
  const { onBack, onBackFocus, onBackBlur, scale = 1 } = props;
  const s = useStyles(sDefinition);
  const t = useT();
  const px = scaler(scale);
  return (
    <Box
      row
      align="center"
      gap={px(18)}
      px={sideGutter(scale)}
      py={px(TOP_BAR_PADDING)}
      style={[s.bar, gradient(SCRIM)]}
    >
      <BackButton
        variant="glass"
        diameter={barButton(scale)}
        style={NO_OUTLINE}
        onFocus={onBackFocus}
        onBlur={onBackBlur}
        onPress={onBack}
        label={t('player.back')}
      />
      <Titles title={props.title} subtitle={props.subtitle} scale={scale} />
      <RightEdge warn={props.warn} actions={props.actions} scale={scale} />
    </Box>
  );
});

type Part<Name extends keyof TopBarProps> = Readonly<Pick<TopBarProps, Name> & { scale: number }>;

// `shrink`: a long film title truncates rather than pushing the warning pill and
// the host's own actions off the right edge of a narrow window.
function Titles({ title, subtitle, scale }: Part<'title' | 'subtitle'>) {
  const sized = useChromeText(scale);
  const s = useStyles(sDefinition);
  return (
    <Box shrink={1} minW={0}>
      <Text lines={1} style={[s.title, sized('title')]}>
        {title}
      </Text>
      {subtitle ? (
        <Text lines={1} style={[s.subtitle, sized('subtitle')]} color="text/60">
          {subtitle}
        </Text>
      ) : null}
    </Box>
  );
}

// The pill is the one thing here that may lose width before the title does: a
// codec notice is a sentence, and it wraps to two lines sooner than it crowds
// out what is playing.
function RightEdge({ warn, actions, scale }: Part<'warn' | 'actions'>) {
  const sized = useChromeText(scale);
  const px = scaler(scale);
  const s = useStyles(sDefinition);
  if (!warn && !actions) {
    return null;
  }
  return (
    <Box shrink={1} ms="auto" row align="center" gap={px(12)}>
      {warn ? (
        <Box shrink={1} radius="pill" bg="accentSoft" px={px(14)} py={px(8)}>
          <Text lines={2} style={[s.warn, sized('subtitle')]} color="accentText">
            {warn}
          </Text>
        </Box>
      ) : null}
      {actions}
    </Box>
  );
}

const sDefinition = styles({
  bar: { absolute: true, start: 0, end: 0, top: 0, pointerEvents: 'box-none' },
  title: { font: 'display', fontWeight: '700', color: 'white' },
  subtitle: { font: 'ui', fontWeight: '500' },
  warn: { font: 'ui', fontWeight: '600' },
});
