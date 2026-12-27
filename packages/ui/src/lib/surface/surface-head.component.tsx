import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { IconButton, type IconButtonProps } from '#ui/components/atoms/icon-button';
import { styles } from '#ui/core';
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

/** What a surface's header holds, with a close button at its end while nothing
 *  else in the surface closes it. */
function SurfaceHead({ gap, children }: Readonly<{ gap?: number; children?: ReactNode }>) {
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
          <Box style={s.close} dataSet={LAST_TO_FOCUS}>
            <SurfaceClose {...CLOSE} />
          </Box>
        </Uncounted>
      ) : null}
    </Box>
  );
}

const LAST_TO_FOCUS = { lastToFocus: '' } as const;

const s = styles({ close: { mt: -6, mb: -6, me: -10 } });

export type { SurfaceCloseProps };
export { SurfaceClose, SurfaceHead };
