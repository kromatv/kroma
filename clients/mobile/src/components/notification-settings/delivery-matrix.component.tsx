import type { PrefsUpdate } from '@kromatv/client/notifications';
import {
  categorySwitched,
  NOTIFICATION_CATEGORY_LABEL,
  type NotificationChannel,
  type PrefsSection,
  prefsSections,
  typeSwitched,
} from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { Box, ListRow, MEMBER_INSET, Row, Switch, Text, useControlMetrics } from '@kromatv/ui/kit';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';

type Channels = Record<NotificationChannel, boolean>;

const CHANNELS = ['inApp', 'push'] as const satisfies readonly NotificationChannel[];
const CHANNEL_LABEL = {
  inApp: 'notifications.channelInApp',
  push: 'notifications.channelPush',
} as const satisfies Record<NotificationChannel, MessageKey>;
const CELL = 64;
const HAIRLINE = 1;

function useDelivery() {
  const client = useClient();
  const queries = useQueryClient();
  const query = client.query.notifications.prefs();
  const prefs = useQuery(query);
  const { mutate: save } = useMutation({
    mutationFn: (update: PrefsUpdate) => client.notifications.setPrefs(update),
    onSuccess: (saved) => queries.setQueryData(query.queryKey, saved),
  });
  return { sections: prefs.data ? prefsSections(prefs.data) : [], save };
}

/** How the account is told about each category and each kind under it: one
 *  switch for the app, one for push. A switch saves at once. */
export function DeliveryMatrix() {
  const t = useT();
  const { sections, save } = useDelivery();
  const explained = sections.find((section) => section.types.length > 0);

  return (
    <Box gap={16}>
      <ChannelNames />
      {sections.map((section) => (
        <CategoryGroup
          key={section.category.category}
          section={section}
          hint={section === explained ? t('notifications.categoryHint') : undefined}
          save={save}
        />
      ))}
    </Box>
  );
}

function ChannelNames() {
  const t = useT();
  const { px } = useControlMetrics();
  return (
    <Row justify="flex-end" px={HAIRLINE + MEMBER_INSET + px} mb={-8}>
      <Cells>
        {(channel) => (
          <Text variant="meta" color="textDim" textAlign="center">
            {t(CHANNEL_LABEL[channel])}
          </Text>
        )}
      </Cells>
    </Row>
  );
}

function Cells({ children }: Readonly<{ children: (channel: NotificationChannel) => ReactNode }>) {
  return (
    <Row gap={8} shrink={0}>
      {CHANNELS.map((channel) => (
        <Box key={channel} w={CELL} align="center">
          {children(channel)}
        </Box>
      ))}
    </Row>
  );
}

interface CategoryGroupProps {
  section: PrefsSection;
  hint: string | undefined;
  save: (update: PrefsUpdate) => void;
}

function CategoryGroup({ section, hint, save }: Readonly<CategoryGroupProps>) {
  const { category, types } = section;
  const t = useT();
  return (
    <ListRow.Group>
      <DeliveryLine
        name={t(NOTIFICATION_CATEGORY_LABEL[category.category])}
        hint={hint}
        channels={category}
        onSwitch={(patch) => save(categorySwitched(category, patch))}
      />
      {types.map((kind) => (
        <DeliveryLine
          key={kind.type}
          name={kind.label}
          channels={kind}
          onSwitch={(patch) => save(typeSwitched(kind, patch))}
        />
      ))}
    </ListRow.Group>
  );
}

interface LineProps {
  name: string;
  hint?: string;
  channels: Channels;
  onSwitch: (patch: Partial<Channels>) => void;
}

function DeliveryLine({ name, hint, channels, onSwitch }: Readonly<LineProps>) {
  const t = useT();
  const { px, py, height } = useControlMetrics();
  return (
    <Row gap={8} px={px} py={py} minH={height}>
      <Box flex minW={0} gap={2}>
        <Text variant="label">{name}</Text>
        {hint ? (
          <Text variant="meta" color="textDim">
            {hint}
          </Text>
        ) : null}
      </Box>
      <Cells>
        {(channel) => (
          <Switch
            label={`${name}, ${t(CHANNEL_LABEL[channel])}`}
            checked={channels[channel]}
            onCheckedChange={(on) => onSwitch({ [channel]: on })}
          />
        )}
      </Cells>
    </Row>
  );
}
