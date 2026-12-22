import type { FacePictureProps } from '@kromatv/core';
import { RTCView } from '@livekit/react-native-webrtc';
import { StyleSheet } from 'react-native';
import { NativePicture } from './native-picture';
import { CutFace, THIS_DEVICE } from './cut-face';

/** The moving picture of a face in a room's call as a native app draws it,
 *  filling the box it is in. Nothing for a picture this app did not make. */
export function NativeFace({ picture, mirrored }: Readonly<FacePictureProps>) {
  if (!(picture instanceof NativePicture)) {
    return null;
  }
  const { stream, track } = picture;
  if (CutFace) {
    const { id, remote, _peerConnectionId: connection } = track;
    const peer = remote ? connection : THIS_DEVICE;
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
