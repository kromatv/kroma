import { z } from 'zod';
import { nativeGoogleCastSdk } from './sdk';

const Reached = z.object({ ipAddress: z.string().nonempty() });

/** The address of the device a Google Cast session is open with, or null. */
export async function castHost(): Promise<string | null> {
  const device = await nativeGoogleCastSdk()?.sessionDevice();
  return Reached.safeParse(device).data?.ipAddress ?? null;
}
