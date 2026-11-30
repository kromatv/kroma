declare module 'virtual:kroma-community' {
  import type { CommunityRegistry } from '#site/lib/community';

  const registries: CommunityRegistry[];
  export default registries;
}
