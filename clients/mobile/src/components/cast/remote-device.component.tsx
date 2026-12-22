import type { CastReceiver } from '@kromatv/client/cast';
import { useCast } from '@kromatv/ui';
import { Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Pressable } from 'react-native';
import type { SheetHandle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { goBack } from '#mobile/lib/nav';
import { spacing, type } from '#mobile/lib/theme';
import { CastSheet } from './cast-sheet.component';
import { receiverOwner } from './receiver-face';

/** Which television the remote drives and whose it is. A press picks another,
 *  or lets go of it for this phone, which closes the remote. */
export function RemoteDevice({ device }: Readonly<{ device: CastReceiver }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const router = useRouter();
  const { select } = useCast();
  const picker = useRef<SheetHandle>(null);
  const playing = device.nowPlaying !== undefined;
  const name = `${device.name} · ${receiverOwner(device, t)}`;

  return (
    <>
      <Pressable onPress={() => picker.current?.present()} style={s.row}>
        <Icon name="cast" size={18} thickness={1.8} color={playing ? 'accent' : 'textMuted'} />
        <Text style={[s.name, !playing && s.nameIdle]}>
          {t(playing ? 'cast.playingOn' : 'cast.connectedTo', { device: name })}
        </Text>
        <Icon name="chevron-right" size={16} thickness={2} color="textMuted" />
      </Pressable>
      <CastSheet
        ref={picker}
        onPick={(id) => {
          picker.current?.dismiss();
          select(id);
          if (!id) {
            goBack(router);
          }
        }}
      />
    </>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: spacing.xs, py: spacing.xs, mb: spacing.sm },
  name: { ...type.caption, flex: true, color: 'accentText' },
  nameIdle: { color: 'textMuted' },
});
