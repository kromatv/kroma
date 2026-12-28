import { z } from 'zod';
import { brandedId } from '../../core/ids';

/** One time people watch a title together, from *Start* until the last of them leaves. */
export const RoomId = brandedId('RoomId');
export type RoomId = z.infer<typeof RoomId>;

/** The secret half of a room's link: whoever holds it may join the room. */
export const RoomKey = brandedId('RoomKey');
export type RoomKey = z.infer<typeof RoomKey>;

/** One device in a room or in its call, named by the device itself for that
 * room: letters, digits, `-` and `_`, at most 64 of them. */
export const PeerId = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/)
  .meta({ id: 'PeerId' })
  .brand<'PeerId'>();
export type PeerId = z.infer<typeof PeerId>;
