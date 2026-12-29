import { usePreviewClips, useT } from '@kromatv/ui';
import { IconButton, type IconButtonProps } from '@kromatv/ui/kit';

interface ClipSoundButtonProps extends Pick<IconButtonProps, 'variant'> {
  diameter?: number;
}

/** Gives the preview clips their sound, or takes it away, from now on. Drawn over
 *  a clip, while it plays. */
export function ClipSoundButton({ variant = 'scrim', diameter }: Readonly<ClipSoundButtonProps>) {
  const t = useT();
  const { sound, choose } = usePreviewClips();
  return (
    <IconButton
      variant={variant}
      diameter={diameter}
      icon={sound ? 'volume' : 'volume-off'}
      label={t(sound ? 'content.muteClip' : 'content.unmuteClip')}
      onPress={() => choose(sound ? 'silent' : 'sound')}
    />
  );
}
