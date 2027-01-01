export { type ChapterTrackView, useChapterTrack } from './hooks/use-chapter-track.hook';
export { useAudioFilter } from './hooks/use-audio-filter.hook';
export { PLAYER_ROOT_ID } from './hooks/use-idle-cursor.hook';
export { RESUME_WINDOW, type ResumeNotice, useResumeNotice } from './hooks/use-resume-notice.hook';
export { AUDIO_FILTER_KEY, audioFilterLabels, storedAudioFilter } from './lib/audio-filter';
export { currentChapter, currentChapterIndex, normalizeChapters } from './lib/chapters';
// No `clamp01`: the kit already exports it.
export { endsAtClock, pct } from './lib/fmt';
export { buildLeanStats, type LeanStatsInput, type LeanStatsVideoHandle } from './lib/lean-stats';
export { type SeekBarPaint, seekBar } from './lib/style';
export {
  type OnScreenData,
  type OnScreenNow,
  lengthOf as sceneLength,
  middleOf as sceneMiddle,
  onScreenAt,
  type OnScreenPart,
  onScreenParts,
  type PersonSeen,
  saysAnything as saysOnScreen,
  songFacts,
} from './lib/on-screen';
export { migrateAppearance } from './lib/stored-appearance';
export {
  DEFAULT_SUB_APPEARANCE,
  SUB_COLOR_NAME,
  SUB_COLORS,
  SUB_EDGES,
  SUB_FONTS,
  type SubEdge,
  type SubFont,
  type SubSize,
  type SubtitleAppearance,
} from './lib/subtitle-appearance';
export { useSubtitleAppearance } from './lib/subtitle-appearance.hook';
export { subtitleStyle, subtitleWindowStyle, withOpacity } from './lib/subtitle-style';
export type {
  PlayerAudioTrack,
  PlayerMarker,
  PlayerReportCategory,
  PlayerStatsItem,
  PlayerSubCapabilities,
  PlayerSubtitleGeneration,
  PlayerVideoTrack,
} from './media-types';
export type { CreditsCardItem } from './parts/credits-card';
export { SKIP_BACK_ICON, SKIP_FORWARD_ICON } from './parts/icons.component';
export { SeekBar, type SeekBarProps } from './parts/seek-bar';
export { type SeekNudge, type SeekTarget, useSeekNudge } from './hooks/use-seek-nudge.hook';
export { OnScreenStrip, type OnScreenStripProps } from './parts/on-screen-strip';
export { POST_PLAY_ART_W, type PostPlayItem } from './parts/post-play';
export { ResumePrompt, type ResumePromptProps } from './parts/resume-prompt';
export type { SubtitleGenBundle, SubtitleGenRequest } from './parts/settings-panel/settings/gen';
export {
  PICTURE_ID as PLAYER_PICTURE_ID,
  STAGE_ID as PLAYER_STAGE_ID,
} from './parts/stage/stage.component';
export { StatsPanel } from './parts/stats-panel';
export { StoryboardFrame, StoryboardThumb } from './parts/storyboard-thumb';
export { SUBTITLE_LAYER_ID as PLAYER_SUBTITLE_ID } from './parts/subtitle-renderer/layer-id';
export { PictureSubtitles } from './parts/subtitle-renderer/picture-subtitles.component';
export type { SurfaceRadius } from './parts/surface-radius';
export { SurfaceRadiusProvider, useSurfaceRadius } from './parts/surface-radius';
export { UP_NEXT_ART_W } from './parts/up-next-card';
export type { UpNextData, UpNextItem } from './parts/up-next-sheet';
export {
  type CoveredEdges,
  PlayerClearance,
  usePlayerClearance,
} from './player-clearance.component';
export type { PlayerRootProps } from './player-root.component';
export { Player } from './player.component';
export type {
  PlayerActionsProps,
  PlayerElsewhereProps,
  PlayerMediaProps,
  PlayerPanelProps,
} from './player-faces.component';
export type { PlayerOnScreenProps } from './player-settings.component';
export type {
  AudioFilterMode,
  Chapter,
  PlaneRect,
  PlayerCloseDetails,
  PlayerCloseReason,
  PlayerController,
  PlayerFlags,
  PlayerMeter,
  PlayerQuality,
  PlayerStats,
  PlayerSub,
  PlayerSurface,
} from './types';
export { TV_FLAGS, WEB_FLAGS } from './types';
