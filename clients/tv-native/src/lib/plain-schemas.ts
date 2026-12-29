import { config } from 'zod';

/** Has zod read data without writing code for each schema first, which takes Hermes longer than
 *  reading a whole library. Call it before the first schema is made. */
export function readSchemasPlainly(): void {
  config({ jitless: true });
}
