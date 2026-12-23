import { z } from 'zod';

const Program = z
  .object({
    url: z.url({ protocol: /^https$/ }),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  })
  .optional();

/** The program every relay runs, as a relay asks for it: what its archive adds up to, and where
 *  it is. `null` when the setting names none. */
export function programLine(configured: unknown): string | null {
  const program = Program.parse(configured);
  return program ? `${program.sha256} ${program.url}\n` : null;
}
