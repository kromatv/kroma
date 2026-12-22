import { useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { copyOfProfile } from './profile-draft';
import type { QualityProfile, RulesView } from './rules-schemas';

interface Editing {
  profile: QualityProfile;
  isNew: boolean;
}

export function useProfileEditing({ profiles, defaultProfile }: RulesView) {
  const t = useT();
  const [editing, setEditing] = useState<Editing | null>(null);

  const copy = (source: QualityProfile, name: string) => {
    const taken = profiles.map(({ id }) => id);
    setEditing({ profile: copyOfProfile(source, name, taken), isNew: true });
  };

  const create = () => {
    const source = profiles.find(({ id }) => id === defaultProfile) ?? profiles[0];
    if (source) {
      copy(source, t('acq.profileNewName'));
    }
  };

  return {
    editing,
    create,
    edit: (profile: QualityProfile) => setEditing({ profile, isNew: false }),
    duplicate: (profile: QualityProfile) =>
      copy(profile, t('acq.profileCopyName', { name: profile.name })),
    close: () => setEditing(null),
  };
}
