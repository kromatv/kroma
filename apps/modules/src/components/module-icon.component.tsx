import { Box } from '@kromatv/ui/kit/atoms/box';
import { Img } from '@kromatv/ui/kit/atoms/img';

export interface ModuleIconProps {
  src: string | null | undefined;
  size: number;
}

/** A module's icon in the rounded square an app store gives one. */
export function ModuleIcon({ src, size }: Readonly<ModuleIconProps>) {
  const radius = size / 4;
  return (
    <Box bg="surface2" radius={radius} w={size} h={size} shrink={0}>
      <Img src={src ?? null} fill fit="cover" radius={radius} />
    </Box>
  );
}
