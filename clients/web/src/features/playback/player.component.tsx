import { RoomBanner, RoomBar, RoomReactionFloat, RoomStage, RoomTiles } from '@kromatv/app';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { playerSubtitle } from '@kromatv/core';
import {
  Player as UnifiedPlayer,
  useChapters,
  useSubtitleAppearance,
  useT,
  useUpNext,
} from '@kromatv/ui';
import { classes, styles } from '@kromatv/ui/kit';
import { useCallback } from 'react';
import { airPlayElsewhere } from '#web/features/playback/cast/airplay-elsewhere';
import { NextAhead } from '#web/features/playback/ahead/next-ahead.component';
import { introAt, nextTitle, soundWarning, wideArt } from '#web/features/playback/player-details';
import { StoppedNotice } from '#web/features/playback/stopped-notice.component';
import { useAdminStop } from '#web/features/playback/use-admin-stop.hook';
import { usePlayerCast } from '#web/features/playback/cast/use-player-cast.hook';
import { useResumeProgress } from '#web/features/playback/use-resume-progress.hook';
import { useViewing } from '#web/features/playback/use-viewing.hook';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useStoryboard } from '#web/shared/lib/playback/use-storyboard.hook';
import { useKidsSession } from '#web/shared/lib/providers/use-kids-session.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const PREVIEW_W = 176;

const s = styles({ inheritCorner: { borderRadius: 'inherit' } });

interface PlayerProps {
  item: MovieView;
  next?: MediaItem | null;
  following?: MediaItem[];
  onPlayItem: (id: ItemId) => void;
  onFollowRoom: (room: Room) => void;
  onGoHome?: () => void;
  onClose: () => void;
  room: Room | null;
}

/** Adapts the web engine to the shared unified `<Player>`; layers on web-only
 *  concerns (admin-stop overlay, session heartbeat). */
export function Player(props: Readonly<PlayerProps>) {
  const { item, next, following, room, onGoHome, onClose } = props;
  const { client } = useWebRuntime();
  const { artwork } = client.media;
  const t = useT();
  const kids = useKidsSession();
  const viewing = useViewing(props);
  const { controller, videoRef, surfaceKey, pb, session, viewer, goOn } = viewing;
  const [appearance, setAppearance] = useSubtitleAppearance();
  const storyboard = useStoryboard(item.id);
  const tileAt = useCallback((sec: number) => storyboard.tile(sec, PREVIEW_W), [storyboard]);
  const upNext = useUpNext(client, t, item, following);
  const chapters = useChapters(client, item.id);
  const { airplay, flags, castHere } = usePlayerCast({ ...viewing, itemId: item.id, onClose });
  const { getPosition } = pb;
  const resumeAt = useResumeProgress({ videoRef, mounted: surfaceKey, item, getPosition });
  const stopped = useAdminStop(item, viewing);
  const art = wideArt(artwork, item);
  const warning = soundWarning(t, item, viewing.playbackMode);
  const intro = introAt(item.markers, pb.cur);

  return (
    <RoomStage
      session={session}
      call={viewing.call}
      offer={viewing.offer}
      viewer={viewer}
      kids={kids}
      title={item.title}
    >
      <NextAhead next={next} markers={item.markers} playhead={pb} />
      <UnifiedPlayer.Root
        controller={controller}
        flags={flags}
        title={item.title}
        onCast={castHere}
        onClose={onClose}
      >
        <UnifiedPlayer.Title>{item.title}</UnifiedPlayer.Title>
        <UnifiedPlayer.Subtitle>{playerSubtitle(t, item)}</UnifiedPlayer.Subtitle>
        {warning ? <UnifiedPlayer.Warning>{warning}</UnifiedPlayer.Warning> : null}
        <UnifiedPlayer.Actions>
          <RoomBar session={session} kids={kids} headphones />
        </UnifiedPlayer.Actions>
        <UnifiedPlayer.Transport chapters={chapters} tileAt={tileAt} />
        <UnifiedPlayer.Subtitles
          appearance={appearance}
          onAppearanceChange={setAppearance}
          gen={viewing.subtitleGen}
        />
        <UnifiedPlayer.UpNext
          data={upNext.data}
          onPlay={(i) => goOn.playItem(ItemId.parse(i.id))}
        />
        <UnifiedPlayer.Credits
          markers={item.markers ?? undefined}
          next={next ? nextTitle(next, wideArt(artwork, next)) : null}
          onPlay={goOn.playNext}
          onCancel={goOn.notNow}
          cancelOn={goOn.calledOff}
        />
        <UnifiedPlayer.PostPlay item={upNext.postPlay} onHome={onGoHome} />
        {intro ? (
          <UnifiedPlayer.SkipIntro
            active={intro.playing}
            onSkip={() => controller.seekTo(intro.endSec)}
          />
        ) : null}
        {resumeAt !== null && !room ? <UnifiedPlayer.Resume at={resumeAt} art={art} /> : null}
        <UnifiedPlayer.Media>
          <video
            key={surfaceKey}
            ref={videoRef}
            playsInline
            crossOrigin="anonymous"
            className={classes(s.inheritCorner)}
          >
            {/* Empty track satisfies the captions requirement; SubtitleRenderer renders cues out-of-band. */}
            <track kind="captions" />
          </video>
        </UnifiedPlayer.Media>
        {airPlayElsewhere(airplay, art)}
        <RoomTiles session={session} viewer={viewer} />
        <RoomBanner session={session} viewer={viewer} kids={kids} />
        <RoomReactionFloat session={session} viewer={viewer} />
        {stopped ? (
          <UnifiedPlayer.Panel>
            <StoppedNotice message={stopped} onClose={onClose} />
          </UnifiedPlayer.Panel>
        ) : null}
      </UnifiedPlayer.Root>
    </RoomStage>
  );
}
