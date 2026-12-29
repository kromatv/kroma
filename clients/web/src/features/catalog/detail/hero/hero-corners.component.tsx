import { usePreviewClips, useT, useThemeAudio } from '@kromatv/ui';
import { BackButton, Box, Ground, IconButton, styles } from '@kromatv/ui/kit';
import { heroSound } from '#web/features/catalog/detail/hero/hero-sound';

const DIAMETER = 42;

const s = styles({
  back: { absolute: true, z: 3, start: 16, top: 16, '@md': { start: 32, top: 26 } },
  sound: { absolute: true, z: 3, end: 16, top: 16, '@md': { end: 32, top: 26 } },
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

/** Plays the title's theme while its page is open, and one button for what is
 * heard, the theme or the clip over the artwork, in the corner across from
 * Back. Nothing without either. */
export function HeroSound({
  themeUrl,
  clipShown,
}: Readonly<{ themeUrl: string | null; clipShown: boolean }>) {
  const t = useT();
  const theme = useThemeAudio(themeUrl);
  const sound = heroSound({ theme, clips: usePreviewClips(), clipShown });
  if (!sound) {
    return null;
  }
  return (
    <Box style={s.sound}>
      <Ground tone="dark">
        <IconButton
          variant="scrim"
          diameter={DIAMETER}
          glyph={19}
          icon={sound.heard ? 'volume' : 'volume-off'}
          label={t(sound.label)}
          onPress={sound.press}
        />
      </Ground>
    </Box>
  );
}
