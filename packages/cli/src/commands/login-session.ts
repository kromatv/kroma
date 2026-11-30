import { z } from 'zod';
import { configPath, readConfig, writeConfig } from '../config';

/** A sign-in's answer: the session token, and the account named by its email
 *  or its name. */
export const Session = z.object({
  token: z.string(),
  user: z
    .object({ email: z.string().optional(), name: z.string().optional() })
    .loose()
    .optional()
    .transform((user) => user?.email ?? user?.name),
});
export type Session = z.infer<typeof Session>;

/** Keeps `session` for `server` and makes that server the default; returns the
 *  file it is kept in. */
export function keepSession(server: string, session: Session): string {
  const config = readConfig();
  config.servers[server] = { token: session.token, user: session.user };
  config.defaultServer = server;
  writeConfig(config);
  return configPath();
}
