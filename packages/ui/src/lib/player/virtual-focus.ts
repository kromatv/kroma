/// <reference path="../types/react-native-tv.d.ts" />
// Every Pressable is focusable by default, and tvOS would run its own focus beside the player's
// virtual one. The fork checks `focusable !== false && isTVSelectable !== false`.

/** Spread onto any player-chrome Pressable. See the file header for why. */
export { UNFOCUSABLE as VIRTUAL_FOCUS } from '#ui/lib/focus/focus-types';
