import type { z } from 'zod';
import { isSigned, type Signed } from './identity';

/** What opening an envelope takes: who must have signed it, and the shape of what it holds. */
export interface Sealed<T> extends Signed {
  schema: z.ZodType<T>;
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The payload `publicKey` signed, or null when it did not sign it or the payload has
 *  another shape. */
export async function opened<T>({ schema, ...signed }: Sealed<T>): Promise<T | null> {
  if (!(await isSigned(signed))) {
    return null;
  }
  const payload = schema.safeParse(parsed(signed.text));
  return payload.success ? payload.data : null;
}
