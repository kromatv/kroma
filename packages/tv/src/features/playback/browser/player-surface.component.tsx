import { classes, style } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { useShellPip, useVideoPip } from '#tv/features/playback/browser/surface-pip';
import type { SurfaceProps } from '#tv/features/playback/player/playback-backend';

const FILL = style({ width: '100%', height: '100%' });
export function PlayerSurface({ pb, title, pip }: Readonly<SurfaceProps>): ReactNode {
  const { surface, objectRef } = pb;
  if (surface === 'avplay') {
    // No child text: AVPlay draws on a hardware plane, and children would show over the video.
    return (
      <object
        ref={objectRef}
        type="application/avplayer"
        className={classes(FILL)}
        aria-label={title}
      />
    );
  }
  if (surface === 'mpv') {
    return <MpvSurface pb={pb} title={title} pip={pip} />;
  }
  return <VideoSurface pb={pb} title={title} pip={pip} />;
}

function MpvSurface({ pb, title, pip }: Readonly<SurfaceProps>): ReactNode {
  useShellPip(pip, pb.aspect);
  return <div className={classes(FILL)} role="img" aria-label={title} />;
}

function VideoSurface({ pb, pip }: Readonly<SurfaceProps>): ReactNode {
  const { videoRef } = pb;
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const bind = (el: HTMLVideoElement | null) => {
    videoRef.current = el;
    setVideo(el);
  };
  useVideoPip(pip, video);
  // The empty track only satisfies the caption rule. `crossOrigin` is needed for the audio filter:
  // the shells load the app from their own origin, and media without CORS is silent in Web Audio.
  return (
    <video ref={bind} autoPlay playsInline crossOrigin="anonymous" style={ROUNDED}>
      <track kind="captions" />
    </video>
  );
}

const ROUNDED = { borderRadius: 'inherit' } as const;
