import { SettingLine } from '@kromatv/module-sdk';
import { Box, ListRow, Switch, Text } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { usePhonePush } from './phone-push.hook';

/** Push on this phone: what it does and its switch, or why this phone cannot
 *  have it. */
export function PhonePushCard() {
  const t = useT();
  const push = usePhonePush();
  const label = t('push.title');
  const failure = push.failure ? (
    <Box role="alert">
      <Text variant="meta" color="danger">
        {push.failure}
      </Text>
    </Box>
  ) : null;

  return (
    <ListRow.Group>
      <SettingLine label={label} hint={push.blocked ?? t('push.description')} note={failure}>
        <Switch
          label={label}
          checked={push.on}
          disabled={push.pending || push.blocked !== null}
          onCheckedChange={push.toggle}
        />
      </SettingLine>
    </ListRow.Group>
  );
}
