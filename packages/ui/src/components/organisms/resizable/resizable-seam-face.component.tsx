import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { space } from '#ui/core/tokens';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { gripBox, HANDLE_THICKNESS, type SeamVariant, stripBox } from './resizable-seam-shape';

const WASH = HANDLE_THICKNESS - space[1] * 2;

const RULE = 2;

interface SeamFaceProps {
  variant: SeamVariant;
  orientation: GroupOrientation;
  slots: Readonly<Record<'seam' | 'rule' | 'grip', StyleProp<ViewStyle>>>;
}

/** What a seam draws: the rule at the end of a column, or the rule and its grip
 *  between two panels. The rule runs the whole edge, so the pointer can see how
 *  far the seam reaches. */
export function SeamFace({ variant, orientation, slots }: Readonly<SeamFaceProps>) {
  if (variant === 'column') {
    return <Box absolute top={space[2]} bottom={space[2]} end={0} w={RULE} style={slots.rule} />;
  }
  return (
    <Box {...stripBox(orientation, WASH)} align="center" justify="center" style={slots.seam}>
      <Box {...stripBox(orientation, RULE)} style={slots.rule} />
      <Box {...gripBox(orientation)} radius="pill" style={slots.grip} />
    </Box>
  );
}
