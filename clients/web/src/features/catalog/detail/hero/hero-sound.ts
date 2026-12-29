import type { PreviewClips, ThemeAudio } from '@kromatv/ui';
import type { MessageKey } from '@kromatv/i18n';

interface HeroSounds {
  theme: ThemeAudio;
  clips: Pick<PreviewClips, 'sound' | 'choose'>;
  clipShown: boolean;
}

/** The button of a title page's sound: whether something is heard, and what a
 * press does about it. */
export interface HeroSoundButton {
  heard: boolean;
  label: MessageKey;
  press: () => void;
}

/** One press silences whatever is heard. In the silence it gives its sound back
 * to the clip while there is one, and to the theme otherwise. */
export function heroSound({ theme, clips, clipShown }: HeroSounds): HeroSoundButton | null {
  const themeOn = theme.active && !theme.muted;
  if (clipShown && clips.sound) {
    const press = () => {
      clips.choose('silent');
      if (themeOn) {
        theme.toggle();
      }
    };
    return { heard: true, label: 'content.muteClip', press };
  }
  if (themeOn) {
    return { heard: true, label: 'content.muteTheme', press: theme.toggle };
  }
  if (clipShown) {
    return { heard: false, label: 'content.unmuteClip', press: () => clips.choose('sound') };
  }
  return theme.active ? { heard: false, label: 'content.unmuteTheme', press: theme.toggle } : null;
}
