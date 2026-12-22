// The shared 10-foot experience, as every shell sees it. Renderer-agnostic on
// purpose, so nothing here may import `react-dom`; see `mount.web.tsx`.

export type { BuildInfo } from '#tv/shared/device/build-metadata';
export type { DeviceNameSource } from '#tv/shared/device/device-name';
export { lateDeviceName } from '#tv/shared/device/device-name';
export type { WakeHintSource } from '#tv/features/cast/wake-hint';
export type { ClientHardware, HardwareSource } from '#tv/shared/device/hardware-readings';
export type { LauncherBackend } from '#tv/shared/launcher/launcher';
export { createSearchRequests, type SearchRequests } from '#tv/shared/search/search-request';
export type { SearchShell, SearchShellProps } from '#tv/shared/search/search-shell';
export type { AnnouncedServer, ServerBrowse } from '#tv/app/server-browse';
export type { TvAppProps } from '#tv/app/tv-app.component';
export { TvApp } from '#tv/app/tv-app.component';
export type { VoiceSearchBackend, VoiceSessionProps } from '#tv/shared/search/voice-search';
export type { VlcPlaneProps } from '#tv/shared/playback/vlc-plane';
export type { DeepLink } from '#tv/shared/preview';
export { createDeepLinks, type DeepLinks } from '#tv/shared/preview';
export type { RoomCallParts } from '#tv/features/playback/player/playback-backend';
