import type { DeviceId } from '@kromatv/client';
import { useCast } from '@kromatv/ui';
import { Icon } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { HeaderButton } from '#mobile/components/header-button.component';
import { CastSheet } from '#mobile/components/cast/cast-sheet.component';
import { useT } from '#mobile/lib/i18n';
import type { SheetHandle } from '#mobile/components/ui';

/** The cast control, always there once signed in: with no television up, its
 *  empty picker says so. */
export function CastIconButton() {
  const t = useT();
  const { active } = useCast();
  const devices = useRef<SheetHandle>(null);
  const drive = useDrive();

  const pick = (id: DeviceId | null) => {
    devices.current?.dismiss();
    drive(id);
  };

  return (
    <>
      <HeaderButton
        label={active ? t('cast.playingOn', { device: active.name }) : t('cast.title')}
        onPress={() => devices.current?.present()}
      >
        <Icon name="cast" size={22} thickness={2} color={active ? 'accent' : 'text'} />
      </HeaderButton>
      <CastSheet ref={devices} onPick={pick} />
    </>
  );
}

function useDrive() {
  const router = useRouter();
  const { select } = useCast();

  return (id: DeviceId | null) => {
    select(id);
    if (id) {
      router.push('/cast');
    }
  };
}
