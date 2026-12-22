import { callOnDemand, FacePicture } from '@kromatv/room-call/native';
import type { RoomCallParts } from '@kromatv/tv';

/** This television's part in a room's call: it plays the others' voices and
 * draws their faces, and its engine loads with the first of them. */
export const nativeCall: RoomCallParts = { media: callOnDemand, Face: FacePicture };
