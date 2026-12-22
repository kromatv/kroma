import { useT, useThemeAudio } from '@kromatv/ui';
import { BackButton, Box, Ground, IconButton } from '@kromatv/ui/kit';

const DIAMETER = 42;
const SIDE = { base: 16, md: 32 } as const;
const TOP = { base: 16, md: 26 } as const;

/** Back, in the corner of the artwork. */
export function HeroBack({ onBack }: Readonly<{ onBack: () => void }>) {
  const t = useT();
  return (
    <Box absolute z={3} start={SIDE} top={TOP}>
      <Ground tone="dark">
        <BackButton diameter={DIAMETER} label={t('common.back')} onPress={onBack} />
      </Ground>
    </Box>
  );
}

/** Plays the title's theme while its page is open, with the button that
 * silences it in the corner across from Back. Nothing without a theme. */
export function HeroTheme({ url }: Readonly<{ url: string | null }>) {
  const t = useT();
  const theme = useThemeAudio(url);
  if (!theme.active) {
    return null;
  }
  return (
    <Box absolute z={3} end={SIDE} top={TOP}>
      <Ground tone="dark">
        <IconButton
          variant="scrim"
          diameter={DIAMETER}
          glyph={19}
          icon={theme.muted ? 'volume-off' : 'volume'}
          label={t(theme.muted ? 'content.unmuteTheme' : 'content.muteTheme')}
          onPress={theme.toggle}
        />
      </Ground>
    </Box>
  );
}
