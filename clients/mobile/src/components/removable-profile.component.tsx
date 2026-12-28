import { ConfirmDialog, ListRow, Menu } from '@kromatv/ui/kit';
import { useDownloads } from '#mobile/lib/downloads/downloads';
import { isOwnedBy } from '#mobile/lib/downloads/owners';
import { useT } from '#mobile/lib/i18n';
import { Avatar } from './avatar.component';
import { ProfileTile } from './onboarding.component';
import type { GateTile } from './profile-gate.component';

function Recalled({ tile }: Readonly<{ tile: GateTile }>) {
  return (
    <ListRow.Line>
      <ListRow.Leading>
        <Avatar uri={tile.avatarUri} name={tile.name} circle={false} />
      </ListRow.Leading>
      <ListRow.Label>{tile.name}</ListRow.Label>
      {tile.caption ? <ListRow.Hint>{tile.caption}</ListRow.Hint> : null}
    </ListRow.Line>
  );
}

interface RemovableProfileProps {
  tile: GateTile;
  disabled: boolean;
  onRemove(): void;
}

/** A profile of the picker, which a long press offers to take off the phone. */
export function RemovableProfile({ tile, disabled, onRemove }: Readonly<RemovableProfileProps>) {
  const t = useT();
  return (
    <Menu.Root label={tile.name}>
      <Menu.Region asChild>
        <ProfileTile
          name={tile.name}
          caption={tile.caption}
          avatarUri={tile.avatarUri}
          busy={tile.busy}
          disabled={disabled}
          offline={tile.offline}
          unavailable={tile.unavailable}
          locked={tile.locked}
          kids={tile.kids}
          onPress={tile.onPress}
        />
      </Menu.Region>
      <Menu.Header>
        <Recalled tile={tile} />
      </Menu.Header>
      <Menu.Item icon="trash" tone="danger" onSelect={onRemove}>
        {t('common.remove')}
      </Menu.Item>
    </Menu.Root>
  );
}

function useConsequence({ profile }: GateTile): string {
  const t = useT();
  const { everyone } = useDownloads();
  const keepsDownloads = everyone.some((entry) => isOwnedBy(entry, profile));
  const effect = t('profiles.removeSub');
  return keepsDownloads ? `${effect} ${t('profiles.removeKeepsDownloads')}` : effect;
}

/** Asks before a profile leaves the phone, and says what stays behind. */
export function RemoveProfileDialog({
  tile,
  onClose,
  onConfirm,
}: Readonly<{ tile: GateTile; onClose(): void; onConfirm(): void }>) {
  const t = useT();
  return (
    <ConfirmDialog
      open
      width="sm"
      destructive
      title={t('profiles.removeTitle', { name: tile.name })}
      description={useConsequence(tile)}
      confirmLabel={t('common.remove')}
      cancelLabel={t('common.cancel')}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
