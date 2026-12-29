import { Box, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

interface RowEndProps {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** A control laid over the end of a pressable row, and not in it: a screen
 *  reader finds nothing inside a row that is itself a button. The row leaves
 *  its width free. */
export function RowEnd({ style, children }: Readonly<RowEndProps>) {
  return (
    <Box pointerEvents="box-none" style={[s.end, style]}>
      {children}
    </Box>
  );
}

const s = styles({
  end: { absolute: true, top: 0, bottom: 0, end: 0, justify: 'center' },
});
