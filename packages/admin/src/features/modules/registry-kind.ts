import type { StoreRegistry } from '@kromatv/client/modules';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

const MARKS = ['official', 'community', 'repository'] as const;

type RegistryKind = (typeof MARKS)[number] | 'added';

interface RegistryFace {
  rank: number;
  icon: IconName;
  name?: MessageKey;
  about?: MessageKey;
}

const FACES: Record<RegistryKind, RegistryFace> = {
  official: {
    rank: 0,
    icon: 'rosette-discount-check',
    name: 'admin.registriesOfficial',
    about: 'admin.moduleStore.registryOfficialHint',
  },
  community: {
    rank: 1,
    icon: 'users-group',
    name: 'admin.registriesCommunity',
    about: 'admin.moduleStore.registryCommunityHint',
  },
  repository: { rank: 2, icon: 'git-branch' },
  added: { rank: 2, icon: 'world' },
};

/** How a registry is shown: KROMA's own first, the community's, then those the
 *  operator added. */
export function faceOf(registry: StoreRegistry): RegistryFace {
  return FACES[MARKS.find((mark) => registry[mark]) ?? 'added'];
}
