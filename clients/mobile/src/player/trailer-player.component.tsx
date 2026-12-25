import { TRAILER_LABEL, youtubeWatchUrl } from '@kromatv/core';
import { type TrailerPlayerProps, useTrailerStream } from '@kromatv/core/react';
import { usePreventRemove } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { Linking } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { ClipChrome } from '#mobile/player/clip/clip-chrome.component';
import { ClipDetails } from '#mobile/player/clip/clip-details.component';
import { useClipEngine } from '#mobile/player/clip/use-clip-engine.hook';
import { PlayerLayout } from '#mobile/player/player-layout.component';
import { PlayerTrouble } from '#mobile/player/player-trouble.component';
import { PortraitHeader } from '#mobile/player/portrait-header.component';
import { PortraitPlaybackStrip } from '#mobile/player/portrait-playback-strip.component';
import { usePlayerPresentation } from '#mobile/player/use-player-presentation.hook';
import { VideoSurface } from '#mobile/player/video-surface.component';

/** A title's trailer in the phone player's chrome. The server fetches it on the
 * first press, so the chrome holds its loading state until the file plays, and
 * a trailer it could not fetch offers YouTube instead. Nothing is saved, and the
 * end of the trailer closes the player. */
export function TrailerPlayer({
  kind,
  tmdbId,
  trailer,
  title,
  onClose,
}: Readonly<TrailerPlayerProps>) {
  const t = useT();
  const client = useClient();
  const { state, src } = useTrailerStream(client, { kind, tmdbId, trailer });
  const clip = useClipEngine(src, title);
  const presentation = usePlayerPresentation();
  const [fill, setFill] = useState(false);
  const label = t(TRAILER_LABEL[trailer.version]);

  const [guarded, setGuarded] = useState(true);
  usePreventRemove(guarded, ({ repeat }) => {
    clip.shutdown();
    setGuarded(false);
    repeat();
  });

  const exit = () => {
    clip.shutdown();
    onClose();
  };
  const leaveAtEnd = useEffectEvent(exit);
  const ended = clip.endedNonce > 0;
  useEffect(() => {
    if (ended) {
      leaveAtEnd();
    }
  }, [ended]);

  if (state === 'failed' || clip.failed) {
    return (
      <PlayerTrouble
        icon="movie-off"
        title={t('trailer.failed')}
        hint={t('trailer.failedHint')}
        action={{
          icon: 'brand-youtube',
          label: t('trailer.openOnYoutube'),
          onPress: () =>
            void Linking.openURL(youtubeWatchUrl(trailer.video)).catch(() => undefined),
        }}
        onBack={exit}
      />
    );
  }

  return (
    <PlayerLayout
      fullscreen={presentation.fullscreen}
      fold={presentation.fold}
      header={<PortraitHeader onBack={exit} />}
      transport={
        <PortraitPlaybackStrip
          engine={clip}
          onFullscreen={presentation.toggle}
          folded={presentation.fold !== null}
        />
      }
      details={<ClipDetails title={title} label={label} />}
      video={
        <VideoSurface player={clip.player} fill={fill}>
          {({ startPip }) => (
            <ClipChrome
              clip={clip}
              title={title}
              subtitle={label}
              fill={fill}
              onZoom={setFill}
              notice={state === 'preparing' ? t('trailer.preparing') : null}
              compact={!presentation.fullscreen}
              folded={presentation.fold !== null}
              onBack={presentation.fullscreen ? presentation.collapse : exit}
              onPip={startPip}
              onFullscreen={presentation.toggle}
            />
          )}
        </VideoSurface>
      }
    />
  );
}
