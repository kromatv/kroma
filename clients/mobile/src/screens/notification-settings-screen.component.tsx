import { styles, useStyles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { DeliveryMatrix } from '#mobile/components/notification-settings/delivery-matrix.component';
import { PhonePushCard } from '#mobile/components/notification-settings/phone-push-card.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';
import { useUnderBar } from '#mobile/lib/bar-room.hook';

export default function NotificationSettingsScreen() {
  const s = useStyles(sDefinition);
  const t = useT();

  return (
    <Screen padded={false} scrolls>
      <PageHeader title={t('notifications.settings')} />
      <ScrollView {...useUnderBar()} contentContainerStyle={s.body}>
        <PhonePushCard />
        <DeliveryMatrix />
      </ScrollView>
    </Screen>
  );
}

const sDefinition = styles({
  body: { gap: spacing.lg, p: spacing.md, ...boxed(contentWidth.grouped) },
});
