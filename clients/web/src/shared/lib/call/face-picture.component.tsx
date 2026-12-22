import type { FacePictureProps } from '@kromatv/app';
import { classes, styles, useStyles } from '@kromatv/ui/kit';
import { useEffect, useRef } from 'react';
import { BrowserPicture } from '#web/shared/lib/call/browser-camera';

const sDefinition = styles({
  face: { w: '100%', h: '100%', objectFit: 'cover' },
  mirrored: { transform: [{ scaleX: -1 }] },
});

/** The moving picture of a face in a room's call, filling the box it is in. It
 *  is silent: the connection that brings it plays the voice. */
export function FacePicture({ picture, mirrored }: Readonly<FacePictureProps>) {
  const s = useStyles(sDefinition);
  const video = useRef<HTMLVideoElement>(null);
  const stream = picture instanceof BrowserPicture ? picture.stream : null;
  useEffect(() => {
    if (video.current) {
      video.current.srcObject = stream;
    }
  }, [stream]);
  return (
    <video
      ref={video}
      autoPlay
      muted
      playsInline
      className={classes(s.face, mirrored ? s.mirrored : null)}
    />
  );
}
