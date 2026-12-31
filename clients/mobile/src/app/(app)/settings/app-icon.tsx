import { AppIconPicker } from '@kromatv/app-icons';
import { SQUARE_PICTURES } from '@kromatv/app-icons/square';
import { styles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { useUnderBar } from '#mobile/lib/bar-room.hook';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

export default function AppIconSettings() {
  const t = useT();

  return (
    <Screen padded={false} scrolls>
      <PageHeader title={t('appIcon.title')} />
      <ScrollView {...useUnderBar()} contentContainerStyle={s.body}>
        <AppIconPicker pictures={SQUARE_PICTURES} aspect={1} />
      </ScrollView>
    </Screen>
  );
}

const s = styles({
  body: { gap: spacing.lg, p: spacing.md, ...boxed(contentWidth.grouped) },
});
