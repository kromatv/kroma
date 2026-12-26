import { moduleIconUrl, useAdminHost } from '@kromatv/module-sdk';
import { Box, type BoxProps, Img } from '@kromatv/ui/kit';
import type { KnownModule } from '#admin/features/modules/module-relations';

interface ModuleIconProps {
  src: string | null | undefined;
  size: number;
  radius?: BoxProps['radius'];
}

/** A module's picture in a square of `size`, or a tinted square while it has
 *  none. */
export function ModuleIcon({ src, size, radius = 'sm' }: Readonly<ModuleIconProps>) {
  return (
    <Box
      w={size}
      h={size}
      shrink={0}
      radius={radius}
      overflow="hidden"
      bg={src ? undefined : 'tint/5'}
    >
      {src ? <Img src={src} fit="cover" fill /> : null}
    </Box>
  );
}

/** Where the server serves the picture of a module it holds. */
export function useInstalledIcon(id: string): string {
  return moduleIconUrl(id, useAdminHost().apiBase);
}

/** The picture of a module the server holds, else the one its catalog row
 *  carries. */
export function useIconOf({ id, installed, entry }: KnownModule): string | null | undefined {
  const served = useInstalledIcon(id);
  return entry?.icon ?? (installed ? served : null);
}
