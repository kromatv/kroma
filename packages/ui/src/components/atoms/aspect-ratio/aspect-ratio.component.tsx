import type { ReactElement } from 'react';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import type { CornerValue } from '#ui/core/tokens/layout';
import { useRingScope } from '#ui/lib/focus-ring/ring-scope';
import { Slot } from '#ui/lib/parts/slot.component';

interface AspectRatioProps extends Omit<BoxProps, 'aspect' | 'radius' | 'overflow' | 'children'> {
  /** Width over height: `16 / 9`, `1`, `9 / 16`. */
  ratio: number;
  /** Defaults to the corner the container it sits in hands what it holds (a
   *  card's, less its padding), and to square outside one. */
  radius?: CornerValue;
  /** One element, laid over the whole box and clipped to it: an `<Img>`, a
   *  gradient, a player. */
  children?: ReactElement;
}

/**
 * A box that keeps a width-to-height ratio before its artwork has a size, and
 * clips the artwork to its corner.
 *
 * ```tsx
 * <AspectRatio ratio={16 / 9} radius="lg">
 *   <Img src={still} alt="Photo" />
 * </AspectRatio>
 * ```
 */
function AspectRatio({ ratio, radius, children, ...box }: Readonly<AspectRatioProps>) {
  const s = useStyles(sDefinition);
  const nested = useRingScope()?.corner;
  return (
    <Box {...box} aspect={ratio} radius={radius ?? nested} overflow="hidden">
      {children ? <Slot style={s.fill}>{children}</Slot> : null}
    </Box>
  );
}

const sDefinition = styles({ fill: { fill: true } });

export type { AspectRatioProps };
export { AspectRatio };
