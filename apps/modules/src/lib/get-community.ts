import { workerContext } from '@kromatv/site-kit/worker-env';
import { createServerFn } from '@tanstack/react-start';
import type { CommunityRegistry } from '#site/lib/community';

/** What the Community section renders: the URL of the community registry on
 *  `origin`, and each listed registry with the modules it serves, read live. */
export async function communityPayload(origin: string): Promise<{
  registry: string;
  registries: CommunityRegistry[];
}> {
  const { COMMUNITY_PATH, communityRegistries } = await import('#site/lib/community-registry');
  const { env, waitUntil } = await workerContext();
  return {
    registry: `${origin}${COMMUNITY_PATH}`,
    registries: await communityRegistries(env, waitUntil),
  };
}

/** The same payload for the site the request arrived at. */
export async function communityForRequest() {
  const { getRequest } = await import('@tanstack/react-start/server');
  return communityPayload(new URL(getRequest().url).origin);
}

export const getCommunity = createServerFn().handler(communityForRequest);
