import type { z } from 'zod';
import { brandedId } from '../../core/ids';

/** One time people watch a title together, from *Start* until the last of them leaves. */
export const RoomId = brandedId('RoomId');
export type RoomId = z.infer<typeof RoomId>;
