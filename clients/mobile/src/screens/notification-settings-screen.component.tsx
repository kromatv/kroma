import { styles, Text, useStyles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { DeliveryMatrix } from '#mobile/components/notification-settings/delivery-matrix.component';
import { PhonePushCard } from '#mobile/components/notification-settings/phone-push-card.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing, type } from '#mobile/lib/theme';

export default function NotificationSettingsScreen() {
  const s = useStyles(sDefinition);
  const t = useT();

  return (
    <Screen padded={false}>
      <PageHeader title={t('notifications.settings')} />
      <ScrollView contentContainerStyle={s.body}>
        <PhonePushCard />
        <Text style={s.group}>{t('notifications.settings')}</Text>
        <DeliveryMatrix />
      </ScrollView>
    </Screen>
  );
}

const sDefinition = styles({
  body: { gap: spacing.sm, p: spacing.md, ...boxed(contentWidth.grouped) },
  group: {
    ...type.small,
    px: 4,
    mt: spacing.md,
    mb: 2,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
});
