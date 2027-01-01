import { type SurfaceRadius, useSurfaceRadius } from '@kromatv/ui';
import { filmSurface, style } from '@kromatv/ui/kit';
import { VideoView } from 'expo-video';
import { type ReactNode, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import type { ExpoVideoEngine } from '#tv/features/playback/player/expo-video-engine';
import type { SurfaceProps } from '#tv/features/playback/player/playback-backend';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';
import type { VlcEngine } from '#tv/features/playback/player/vlc-engine';
import { getVlcPlane } from '#tv/shared/playback/vlc-plane';

const CLIP = style({ overflow: 'hidden' });
export function PlayerSurface({ pb, title, pip }: Readonly<SurfaceProps>): ReactNode {
  // A rounded ancestor does not clip an AVPlayerLayer.
  const radius = useSurfaceRadius();
  if (pb.surface === 'vlc') {
    return <VlcSurface pb={pb} title={title} radius={radius} />;
  }
  // `engineRef` is a ref, so `surfaceNonce` tells React that the engine has a new player.
  const engine = pb.engineRef.current as ExpoVideoEngine | null;
  const player = engine?.videoPlayer ?? null;
  if (!player) {
    return null;
  }
  const { attach, onStart, onStop } = pip;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, CLIP, { borderRadius: radius }]}>
      <VideoView
        // expo-video binds its player at mount.
        key={pb.surfaceNonce}
        ref={attach}
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        // Android: SurfaceView keeps 10-bit HDR passthrough; TextureView drops the HDR dataspace
        // and crushes HDR10 to near-black. StageCornerMask rounds the settings card without an
        // offscreen borderRadius clip.
        surfaceType={filmSurface()}
        // The platform's controls would answer the remote before the chrome.
        nativeControls={false}
        accessibilityLabel={title}
        allowsPictureInPicture
        onPictureInPictureStart={onStart}
        onPictureInPictureStop={() => onStop(player.playing)}
      />
    </Animated.View>
  );
}

// libVLC binds to its surface, so the plane is the player: the engine cannot exist without it.
function VlcSurface({
  pb,
  title,
  radius,
}: Readonly<{ pb: Playback; title: string; radius: SurfaceRadius }>): ReactNode {
  const [Plane] = useState(getVlcPlane);
  const current = pb.engineRef.current;
  // `surface` says vlc one render before the engine is rebuilt, so the kind is checked, not
  // assumed.
  const engine = current?.kind === 'vlc' ? (current as VlcEngine) : null;
  if (!Plane || !engine) {
    return null;
  }
  return (
    <Animated.View style={[StyleSheet.absoluteFill, CLIP, { borderRadius: radius }]}>
      <Plane
        sourceUri={engine.source.uri}
        startMs={engine.source.startMs}
        {...engine.viewState}
        style={StyleSheet.absoluteFill}
        accessibilityLabel={title}
        onPlayerTime={(e) => {
          const { timeMs, lengthMs, lostPictures, displayedPictures, inputBitrate } = e.nativeEvent;
          if (lostPictures != null && displayedPictures != null && inputBitrate != null) {
            engine.reportStats({ lostPictures, displayedPictures, inputBitrate });
          }
          engine.reportTime(timeMs, lengthMs);
        }}
        onPlayerLoad={(e) => engine.reportTime(0, e.nativeEvent.lengthMs)}
        onPlayerState={(e) => engine.reportState(e.nativeEvent.state, e.nativeEvent.percent)}
        onPlayerError={() => engine.reportError()}
      />
    </Animated.View>
  );
}
