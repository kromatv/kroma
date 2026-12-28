import { z } from 'zod';

function between(least: number, most: number) {
  const error = `takes a number from ${least} to ${most}`;
  return z.coerce.number({ error }).min(least, error).max(most, error).optional();
}

const Words = z.string().optional();

/** What `kroma icon` was asked to change, each part named after its option.
 *  Sizes and finishes are in percent, angles in degrees. */
const IconRequest = z.object({
  icon: Words,
  letters: Words,
  drawing: Words,
  ground: Words,
  ink: Words,
  angle: between(0, 360),
  size: between(5, 150),
  stroke: between(0.25, 4),
  turn: between(-180, 180),
  shadow: between(0, 100),
  gloss: between(0, 100),
  grain: between(0, 100),
});
export type IconRequest = z.infer<typeof IconRequest>;

/** Reads the options as they were typed. Throws on those that cannot be
 *  followed, one line each. */
export function iconRequest(typed: Readonly<Record<string, string | undefined>>): IconRequest {
  const read = IconRequest.safeParse(typed);
  if (read.success) {
    return read.data;
  }
  const refused = read.error.issues.map(({ path, message }) => `--${path.join()} ${message}`);
  throw new Error(refused.join('\n'));
}

export const asksForSomething = (request: IconRequest): boolean =>
  Object.values(request).some((value) => value !== undefined);
