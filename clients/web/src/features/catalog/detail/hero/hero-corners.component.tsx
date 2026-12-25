import { useT, useThemeAudio } from '@kromatv/ui';
import { BackButton, Box, Ground, IconButton, styles } from '@kromatv/ui/kit';

const DIAMETER = 42;

const s = styles({
  back: { absolute: true, z: 3, start: 16, top: 16, '@md': { start: 32, top: 26 } },
  theme: { absolute: true, z: 3, end: 16, top: 16, '@md': { end: 32, top: 26 } },
});

/** Back, in the corner of the artwork. */
export function HeroBack({ onBack }: Readonly<{ onBack: () => void }>) {
  const t = useT();
  return (
    <Box style={s.back}>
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
    <Box style={s.theme}>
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
