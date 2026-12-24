import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

/** Where a glide box stands, in its parent's coordinates. */
export interface GlideRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A box that travels to each rect it is given and fades out on null, keeping its last
 *  place. A native television has it jump instead (see glide-box.component.tsx). */
export interface GlideBoxProps {
  rect: GlideRect | null;
  /** A transition's length on the browser targets; on native, the response of the spring. */
  durationMs: number;
  /** Only x and width travel, x on the compositor; y and height are taken as given. */
  slideX?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Drawn inside the box, which carries it along. */
  children?: ReactNode;
}
