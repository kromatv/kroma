/** Cloudflare's rate limiter binding. Declared here rather than pulled from
 *  `@cloudflare/workers-types`, which this repository does not install. */
export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
