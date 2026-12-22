import type { FacePictureProps } from '@kromatv/core';

type NativeFaceModule = typeof import('./native-face.component');

const nativeFace = (): NativeFaceModule => require('./native-face.component');

/** The moving picture of a face in a room's call, filling the box it is in. It
 *  loads with the first face, as what draws one loads the app's WebRTC
 *  engine. */
export function FacePicture(props: Readonly<FacePictureProps>) {
  const { NativeFace } = nativeFace();
  return <NativeFace {...props} />;
}
