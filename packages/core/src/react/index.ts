// React bindings for the shared domain logic - `@kromatv/core/react`. The
// domain layer (`@kromatv/core`) is deliberately React-free, so headless React
// logic that every client drives the same way lives here instead, parameterized
// over a HOST adapter for the pieces that differ per app (session, client
// instance). No components or styles - that is @kromatv/ui's floor.

export type { AskedTitle, TitleAsk } from './ask-for-title.hook';
export { useAskForTitle } from './ask-for-title.hook';
export type { CreateKidsHost } from './create-kids.hook';
export { useCreateKids } from './create-kids.hook';
export type { KidsCountry } from './kids-country.hook';
export { useKidsCountry } from './kids-country.hook';
export { useDebouncedValue } from './debounced-value.hook';
export type { DeviceKids, DeviceKidsHost } from './device-kids.hook';
export { useDeviceKids } from './device-kids.hook';
export type {
  CheckPrompt,
  CheckPromptOptions,
  HandoffAttempt,
  HandoffOutcome,
  HandoffPicker,
  HandoffPickerOptions,
} from './handoff-picker';
export {
  HANDOFF_OUTCOME_MS,
  handoffRowHint,
  useCheckPrompt,
  useHandoffPicker,
} from './handoff-picker';
export type { LangPatch, LangPrefs, LangPrefsHost, LangPrefUser } from './lang-prefs';
export { normalizeLangPref, prefValue, useLangPrefs } from './lang-prefs';
export type { NearbyTvs } from './nearby-tvs.hook';
export { useNearbyTvs } from './nearby-tvs.hook';
export type { HeldSeekTransport } from './seek-hold.hook';
export { useHeldSeek } from './seek-hold.hook';
export { useBriefly } from './together/briefly.hook';
export { DUCKED, useFilmDuck } from './together/film-duck.hook';
export { useLiveRoom, useLiveSession } from './together/live-room.hook';
export type { PlayerToggle, ToggledPlayer } from './together/outside-toggles.hook';
export { useOutsideToggles } from './together/outside-toggles.hook';
export type { RoomBannerShown } from './together/room-banner.hook';
export { useRoomBanner } from './together/room-banner.hook';
export type { HeardCall } from './together/room-call-now';
export { RoomCallContext, useCallNow, useSpeaking } from './together/room-call-now';
export type { CallOpening } from './together/room-call.hook';
export { useRoomCall } from './together/room-call.hook';
export { MOVE_SAID } from './together/room-change-said';
export { fromOthers, useRoomChat } from './together/room-chat';
export type { RoomControls, RoomTransport } from './together/room-controller';
export { roomTransport, useRoomController } from './together/room-controller';
export type { RoomNext, RoomNextOptions } from './together/room-next.hook';
export { useRoomNext } from './together/room-next.hook';
export type { PresenceOpening } from './together/room-presence.hook';
export { useRoomPresence } from './together/room-presence.hook';
export type { ReactionShown, ReactionsWatched } from './together/room-said.hook';
export { useRoomMessage, useRoomReactions } from './together/room-said.hook';
export type { RoomOpening, RoomReadiness } from './together/room-session.hook';
export { useRoomSession } from './together/room-session.hook';
export type { TrailerState } from './trailer-preparation.hook';
export { useTrailerPreparation } from './trailer-preparation.hook';
