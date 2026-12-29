import { usePreviewClips, useT } from '@kromatv/ui';
import { IconButton } from '@kromatv/ui/kit';

interface ClipSoundButtonProps {
  diameter?: number;
}

/** Gives the preview clips their sound, or takes it away, from now on. Drawn over
 *  a clip, while it plays. */
export function ClipSoundButton({ diameter }: Readonly<ClipSoundButtonProps>) {
  const t = useT();
  const { sound, choose } = usePreviewClips();
  return (
    <IconButton
      variant="scrim"
      diameter={diameter}
      icon={sound ? 'volume' : 'volume-off'}
      label={t(sound ? 'content.muteClip' : 'content.unmuteClip')}
      onPress={() => choose(sound ? 'silent' : 'sound')}
    />
  );
}
