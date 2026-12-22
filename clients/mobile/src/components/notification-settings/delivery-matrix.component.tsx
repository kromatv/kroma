import type { PrefsUpdate } from '@kromatv/client/notifications';
import {
  categorySwitched,
  NOTIFICATION_CATEGORY_LABEL,
  type NotificationChannel,
  type PrefsSection,
  prefsSections,
  typeSwitched,
} from '@kromatv/core';
import { Box, fontSizes, styles, Switch, Text, useStyles } from '@kromatv/ui/kit';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius, type } from '#mobile/lib/theme';

type Channels = Record<NotificationChannel, boolean>;

/** How the account is told about each category and each kind under it: one
 *  switch for the app, one for push. A switch saves at once. */
export function DeliveryMatrix() {
  const s = useStyles(sDefinition);
  const t = useT();
  const client = useClient();
  const queries = useQueryClient();
  const query = client.query.notifications.prefs();
  const prefs = useQuery(query);
  const { mutate: save } = useMutation({
    mutationFn: (update: PrefsUpdate) => client.notifications.setPrefs(update),
    onSuccess: (saved) => queries.setQueryData(query.queryKey, saved),
  });

  return (
    <>
      <Box style={s.header}>
        <Text style={s.headerSpacer} />
        <Text style={s.headerCell}>{t('notifications.channelInApp')}</Text>
        <Text style={s.headerCell}>{t('notifications.channelPush')}</Text>
      </Box>
      {(prefs.data ? prefsSections(prefs.data) : []).map((section) => (
        <CategoryCard key={section.category.category} section={section} save={save} />
      ))}
    </>
  );
}

function CategoryCard({
  section: { category, types },
  save,
}: Readonly<{ section: PrefsSection; save(update: PrefsUpdate): void }>) {
  const s = useStyles(sDefinition);
  const t = useT();

  return (
    <Box style={s.card}>
      <Row channels={category} onSwitch={(patch) => save(categorySwitched(category, patch))}>
        <Text style={s.category}>{t(NOTIFICATION_CATEGORY_LABEL[category.category])}</Text>
        {types.length > 0 ? <Text style={s.hint}>{t('notifications.categoryHint')}</Text> : null}
      </Row>
      {types.map((kind) => (
        <Row key={kind.type} channels={kind} onSwitch={(patch) => save(typeSwitched(kind, patch))}>
          <Text style={s.kind}>{kind.label}</Text>
        </Row>
      ))}
    </Box>
  );
}

interface RowProps {
  channels: Channels;
  onSwitch(patch: Partial<Channels>): void;
  children: ReactNode;
}

function Row({ channels, onSwitch, children }: Readonly<RowProps>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.row}>
      <Box style={s.rowText}>{children}</Box>
      <Box style={s.cell}>
        <Switch checked={channels.inApp} onCheckedChange={(inApp) => onSwitch({ inApp })} />
      </Box>
      <Box style={s.cell}>
        <Switch checked={channels.push} onCheckedChange={(push) => onSwitch({ push })} />
      </Box>
    </Box>
  );
}

const sDefinition = styles({
  header: { row: true, align: 'center', px: 12 },
  headerSpacer: { flex: true },
  headerCell: {
    ...type.small,
    w: 64,
    color: 'textDim',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontSize: fontSizes.micro,
  },
  card: { px: 12, py: 8, bg: 'surface1', radius: radius.lg },
  row: { row: true, align: 'center', py: 10 },
  rowText: { flex: true, gap: 2 },
  category: { ...type.body, color: 'text' },
  kind: { ...type.body, color: 'textDim' },
  hint: { ...type.small, color: 'textDim' },
  cell: { align: 'center', w: 64 },
});
