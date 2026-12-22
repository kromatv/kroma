import type { FacePictureProps } from '@kromatv/core';
import { RTCView } from '@livekit/react-native-webrtc';
import { StyleSheet } from 'react-native';
import { PhonePicture } from '#mobile/lib/call/phone-picture';
import { CutFace, THIS_PHONE } from '../../../modules/room-call';

/** The moving picture of a face in a room's call as the phone draws it, filling
 *  the box it is in. Nothing for a picture the phone did not make. */
export function PhoneFace({ picture, mirrored }: Readonly<FacePictureProps>) {
  if (!(picture instanceof PhonePicture)) {
    return null;
  }
  const { stream, track } = picture;
  if (CutFace) {
    const { id, remote, _peerConnectionId: connection } = track;
    const peer = remote ? connection : THIS_PHONE;
    return <CutFace style={StyleSheet.absoluteFill} track={{ id, peer }} mirrored={mirrored} />;
  }
  return (
    <RTCView
      style={StyleSheet.absoluteFill}
      streamURL={stream.toURL()}
      objectFit="cover"
      mirror={mirrored}
    />
  );
}
