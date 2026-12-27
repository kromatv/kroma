import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { IconButton, type IconButtonProps } from '#ui/components/atoms/icon-button';
import { type StyleScope, sharedStyle, useStyleScope } from '#ui/core';
import { useTDefault } from '#ui/services/i18n';
import { useInsideFocusScope } from '../focus/focus-presence';
import { Uncounted, useWayOut } from './way-out';

/** Everything an icon button takes except what dismissing the surface decides:
 *  the glyph, the accessible name and what pressing it does. */
type SurfaceCloseProps = Omit<IconButtonProps, 'icon' | 'label' | 'onPress' | 'children'>;

/** The way out, wired to the Root's `onClose`. Renders nothing when the surface
 *  cannot be dismissed, so a header composed by a caller needs no condition of
 *  its own. */
function SurfaceClose({ variant = 'ghost', ...button }: Readonly<SurfaceCloseProps>) {
  const { onClose } = useWayOut();
  const t = useTDefault();
  if (!onClose) {
    return null;
  }
  return (
    <IconButton
      {...button}
      variant={variant}
      icon="x"
      label={t('common.close')}
      onPress={onClose}
    />
  );
}

const CLOSE = { diameter: 40, glyph: 20 } as const;

const CORNER = 6;

const LAST_TO_FOCUS = { lastToFocus: '' } as const;

const cornerOf = ({ x, y }: Readonly<SurfacePad>, scope: StyleScope) =>
  sharedStyle(
    `surface:corner:${x}:${y}`,
    { marginTop: CORNER - y, marginBottom: CORNER - y, marginEnd: CORNER - x },
    scope,
  );

interface SurfacePad {
  x: number;
  y: number;
}

interface SurfaceHeadProps {
  /** The header's own padding, which the close button reaches back over. */
  pad: SurfacePad;
  gap?: number;
  children?: ReactNode;
}

/** {@link SurfaceClose} in the corner of a surface whose header is padded by
 *  `pad`, for a row that starts at the top of that header. */
function CornerClose({ pad, ...button }: Readonly<SurfaceCloseProps & { pad: SurfacePad }>) {
  const { onClose } = useWayOut();
  const corner = cornerOf(pad, useStyleScope());
  if (!onClose) {
    return null;
  }
  return (
    <Box style={corner} dataSet={LAST_TO_FOCUS}>
      <SurfaceClose {...CLOSE} {...button} />
    </Box>
  );
}

/** What a surface's header holds, with a close button in the corner of the
 *  surface while nothing else in it closes it. */
function SurfaceHead({ pad, gap, children }: Readonly<SurfaceHeadProps>) {
  const { missing } = useWayOut();
  if (useInsideFocusScope()) {
    return children;
  }
  return (
    <Box row gap={12}>
      <Box flex minW={0} gap={gap}>
        {children}
      </Box>
      {missing ? (
        <Uncounted>
          <CornerClose pad={pad} />
        </Uncounted>
      ) : null}
    </Box>
  );
}

export type { SurfaceCloseProps };
export { CornerClose, SurfaceClose, SurfaceHead };
