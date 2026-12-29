import { apiErrorText } from '@kromatv/client';
import type { HomeArrangement, HomeRows } from '@kromatv/client/admin';
import { readsKey } from '@kromatv/client/query';
import { SettingLine, useAdminHost, useAsyncAction, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, IconWell, ListRow, Section, Switch, Text, useBreakpoint } from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import {
  type ListedRow,
  listedRows,
  withAutomatic,
  withMoved,
  withShown,
} from '#admin/features/home-page/home-rows';
import type { Move } from '#admin/shared/arrange/arrange';
import { ArrangedLine, type LinePlace } from '#admin/shared/arrange/arranged-line.component';
import { DialogError } from '#admin/shared/dialogs/dialog-error.component';
import { Polled } from '#admin/shared/page/poll-status.component';
import { SettingsPage } from '#admin/shared/page/settings-page.component';

const POLL_MS = 30_000;
const ROWS_KEY = ['admin', 'home-rows'];

function useHomeRows() {
  const t = useT();
  const { client } = useAdminHost();
  const queryClient = useQueryClient();
  const poll = usePoll(ROWS_KEY, () => client.admin.homeRows(), POLL_MS);
  const { busy, error, run } = useAsyncAction();
  const arrange = (next: HomeArrangement) =>
    void run(
      async () => {
        queryClient.setQueryData(ROWS_KEY, await client.admin.arrangeHome(next));
        await queryClient.invalidateQueries({
          queryKey: readsKey(client.baseUrl, 'media', 'homeCards'),
        });
      },
      (reason) => apiErrorText(reason, t('error.serverBody')),
    );
  return { poll, busy, error, arrange };
}

interface HomeRowLineProps {
  row: ListedRow;
  place: LinePlace;
  busy: boolean;
  onMove: (move: Move) => void;
  onShow: (shown: boolean) => void;
}

function HomeRowLine({ row, ...line }: Readonly<HomeRowLineProps>) {
  const t = useT();
  const isPhone = useBreakpoint() === 'base';
  const name = t(row.label);
  return (
    <ArrangedLine
      {...line}
      name={name}
      hint={t(row.hint)}
      leading={isPhone ? null : <IconWell name={row.icon} size="sm" />}
      shown={row.shown}
      showLabel={t('admin.homePage.show', { name })}
    />
  );
}

interface ArrangedRowsProps {
  rows: HomeRows;
  busy: boolean;
  arrange: (next: HomeArrangement) => void;
}

function OrderLine({ rows, busy, arrange }: Readonly<ArrangedRowsProps>) {
  const t = useT();
  const name = t('admin.homePage.automatic');
  return (
    <ListRow.Group>
      <SettingLine label={name} hint={t('admin.homePage.automaticHint')}>
        <Switch
          checked={rows.order.length === 0}
          disabled={busy}
          label={name}
          onCheckedChange={(isAutomatic) => arrange(withAutomatic(rows, { isAutomatic }))}
        />
      </SettingLine>
    </ListRow.Group>
  );
}

function ArrangedRows(props: Readonly<ArrangedRowsProps>) {
  const { rows, busy, arrange } = props;
  const t = useT();
  const listed = listedRows(rows);
  return (
    <Box gap={28} mt={24}>
      <OrderLine {...props} />
      <Section.Root>
        <Section.Header>
          <Section.Title>{t('admin.homePage.rows')}</Section.Title>
        </Section.Header>
        <ListRow.Group>
          {listed.map((row, index) => (
            <HomeRowLine
              key={row.kind}
              row={row}
              place={{ index, count: listed.length }}
              busy={busy}
              onMove={(move) => arrange(withMoved(rows, move))}
              onShow={(shown) => arrange(withShown(rows, { id: row.kind, shown }))}
            />
          ))}
        </ListRow.Group>
      </Section.Root>
    </Box>
  );
}

function ArrangedHome() {
  const { poll, busy, error, arrange } = useHomeRows();
  return (
    <>
      {error ? (
        <Box mt={20} accessibilityRole="alert">
          <DialogError error={error} />
        </Box>
      ) : null}
      <Polled poll={poll}>
        {(rows) => <ArrangedRows rows={rows} busy={busy} arrange={arrange} />}
      </Polled>
    </>
  );
}

function AlwaysFirst() {
  const t = useT();
  return (
    <Text variant="meta" color="textDim" mt={12}>
      {t('admin.homePage.first')}
    </Text>
  );
}

/** The rows of the home, the same for every account on every app: a switch
 *  that hides each kind, arrows that move it, and one that gives the order
 *  back to the server. A change applies as it is made. */
export function HomePageScreen() {
  return (
    <SettingsPage title="admin.navHomePage" subtitle="admin.homePage.sub">
      <ArrangedHome />
      <AlwaysFirst />
    </SettingsPage>
  );
}
