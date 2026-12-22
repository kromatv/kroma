import type { FacePictureProps } from '@kromatv/core';

type PhoneFaceModule = typeof import('#mobile/lib/call/phone-face.component');

const phoneFace = (): PhoneFaceModule => require('#mobile/lib/call/phone-face.component');

/** The moving picture of a face in a room's call, filling the box it is in. It
 *  loads with the first face, as what draws one loads the phone's WebRTC
 *  engine. */
export function PhoneFacePicture(props: Readonly<FacePictureProps>) {
  const { PhoneFace } = phoneFace();
  return <PhoneFace {...props} />;
}
