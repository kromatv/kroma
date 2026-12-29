import type { PublicUser } from '@kromatv/client/accounts';
import type { FlagAudience, FlagRow } from '@kromatv/client/flags';
import { resolveImageUrl } from '@kromatv/core';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Avatar, ChoiceList, Dialog } from '@kromatv/ui/kit';
import { useState } from 'react';
import { peopleOf } from '#admin/features/feature-flags/feature-audience';

const FACE_SIZE = 34;

interface FeaturePeopleDialogProps {
  feature: FlagRow;
  people: readonly PublicUser[];
  onAudience: (audience: FlagAudience) => void;
  onClose: () => void;
}

function Person({ person }: Readonly<{ person: PublicUser }>) {
  const { apiBase } = useAdminHost();
  const picture = resolveImageUrl(apiBase, person.avatarUrl);
  return (
    <ChoiceList.Item value={person.id}>
      <ChoiceList.Media>
        <Avatar name={person.username} src={picture} size={FACE_SIZE} circle />
      </ChoiceList.Media>
      <ChoiceList.Label>{person.username}</ChoiceList.Label>
    </ChoiceList.Item>
  );
}

interface PeopleProps {
  label: string;
  people: readonly PublicUser[];
  picked: string[];
  onPicked: (picked: string[]) => void;
}

function People({ label, people, picked, onPicked }: Readonly<PeopleProps>) {
  return (
    <ChoiceList.Root mode="multiple" label={label} value={picked} onValueChange={onPicked}>
      {people.map((person) => (
        <Person key={person.id} person={person} />
      ))}
    </ChoiceList.Root>
  );
}

/** The people of the server, checked to be the only ones who have a feature. */
export function FeaturePeopleDialog(props: Readonly<FeaturePeopleDialogProps>) {
  const { feature, people, onAudience, onClose } = props;
  const t = useT();
  const [picked, setPicked] = useState(() => peopleOf(feature.audience));
  const accounts = people.filter(({ id }) => picked.includes(id)).map(({ id }) => id);
  const save = () => {
    onAudience({ to: 'accounts', accounts });
    onClose();
  };
  return (
    <Dialog.Root
      open
      title={feature.name}
      description={t('admin.featurePeopleHint')}
      width="md"
      onClose={onClose}
    >
      <People label={feature.name} people={people} picked={accounts} onPicked={setPicked} />
      <Dialog.Actions
        cancelLabel={t('common.cancel')}
        confirmLabel={t('common.save')}
        disabled={accounts.length === 0}
        onCancel={onClose}
        onConfirm={save}
      />
    </Dialog.Root>
  );
}
