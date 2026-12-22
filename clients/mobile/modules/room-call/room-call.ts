import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import { Platform, type ViewProps } from 'react-native';

/** What an Android {@link CutFace} draws: the camera `track` of the connection
 * `peer`, or of this phone with {@link THIS_PHONE}, turned as a mirror would
 * when `mirrored`. */
export interface CutFaceProps extends ViewProps {
  track: { id: string; peer: number };
  mirrored: boolean;
}

/** The `peer` of this phone's own camera. */
export const THIS_PHONE = -1;

/** The moving picture of a face on Android, which a round box can cut round:
 * the WebRTC library's own is a window behind the app's, which none can. Null
 * elsewhere, where the library's is cut like any view. */
export const CutFace: ComponentType<CutFaceProps> | null =
  Platform.OS === 'android' ? requireNativeView<CutFaceProps>('RoomCall') : null;
