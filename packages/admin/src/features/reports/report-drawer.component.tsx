import type { Report, ReportStatus, ReportSubjectKind } from '@kromatv/client/reports';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Avatar,
  Box,
  Button,
  Drawer,
  IconButton,
  type IconName,
  Row,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { createCallable } from 'react-call';
import { AdminLink, type AdminPath } from '#admin/shared/platform/admin-platform';
import { Pill } from '#admin/shared/pills/pill.component';
import { categoryMeta, kindLabelKey, soft, statusMeta } from '#admin/features/reports/report-meta';

/** What the queue does to a report: the change, the list refresh and the
 *  notice. Each rejects when the server refused, so the drawer keeps the
 *  report as it was. */
export interface ReportActions {
  resolve: (report: Report) => Promise<void>;
  dismiss: (report: Report) => Promise<void>;
  reopen: (report: Report) => Promise<void>;
  remove: (report: Report) => Promise<void>;
}

const MOVE: Record<ReportStatus, keyof ReportActions> = {
  resolved: 'resolve',
  dismissed: 'dismiss',
  open: 'reopen',
};

const TITLE_PAGE: Partial<Record<ReportSubjectKind, AdminPath>> = {
  movie: '/movies/$id',
  show: '/shows/$id',
};

function Identity({ report }: Readonly<{ report: Report }>) {
  const t = useT();
  const cat = categoryMeta(report.category);
  const st = statusMeta(report.status);
  return (
    <>
      <Row between mb={16}>
        <Text variant="overline" color="textDim">
          {t('reports.sheet')}
        </Text>
        <Drawer.Close />
      </Row>
      <Row wrap gap={8} mb={10}>
        <Pill ink={cat.color} bg={soft(cat.color)} variant="overline">
          {t(cat.labelKey)}
        </Pill>
        <Pill ink={st.color} bg={soft(st.color)} variant="overline">
          {t(st.labelKey)}
        </Pill>
        <Text variant="overline" color="textDim">
          {t(kindLabelKey(report.subjectKind))}
        </Text>
      </Row>
      <Text variant="h2" accessibilityRole="header">
        {report.subjectTitle}
      </Text>
    </>
  );
}

function Reporter({ report }: Readonly<{ report: Report }>) {
  const t = useT();
  const at = new Date(report.createdAt);
  return (
    <>
      <Text variant="overline" color="textDim" mb={12}>
        {t('reports.reportedBy')}
      </Text>
      <Row gap={12} px={16} py={14} radius="xl" bg="surface1" border="tint/7">
        <Avatar name={report.reportedByName ?? '?'} size={34} circle />
        <Box shrink={1} minW={0}>
          <Text variant="label" lines={1}>
            {report.reportedByName ?? t('reports.unknownUser')}
          </Text>
          <Text variant="meta" color="textDim">
            {at.toLocaleDateString()}{' '}
            {at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </Box>
      </Row>
    </>
  );
}

function Message({ message }: Readonly<{ message: string | null }>) {
  const t = useT();
  if (!message) {
    return (
      <Text variant="meta" color="textDim" mt={16}>
        {t('reports.noMessage')}
      </Text>
    );
  }
  return (
    <Box mt={16} px={16} py={14} radius="xl" bg="surface1" border="tint/7">
      <Text variant="meta" color="textMuted">
        {message}
      </Text>
    </Box>
  );
}

function TitleLink({ report, onFollow }: Readonly<{ report: Report; onFollow: () => void }>) {
  const t = useT();
  const to = TITLE_PAGE[report.subjectKind];
  if (!to) {
    return null;
  }
  return (
    <Row mt={16} self="flex-start">
      <AdminLink to={to} params={{ id: report.subjectId }} onFollow={onFollow}>
        <Button variant="glass" size="sm" icon="external-link" label={t('reports.viewTitle')} />
      </AdminLink>
    </Row>
  );
}

interface MovesProps {
  status: ReportStatus;
  busy: boolean;
  move: (next: ReportStatus) => void;
}

interface Step {
  next: ReportStatus;
  icon: IconName;
  label: MessageKey;
  lead?: boolean;
}

const REOPEN: readonly Step[] = [
  { next: 'open', icon: 'arrow-back-up', label: 'reports.actionReopen' },
];

const STEPS: Record<ReportStatus, readonly Step[]> = {
  open: [
    { next: 'resolved', icon: 'check', label: 'reports.actionResolve', lead: true },
    { next: 'dismissed', icon: 'x', label: 'reports.actionDismiss' },
  ],
  resolved: REOPEN,
  dismissed: REOPEN,
};

function Moves({ status, busy, move }: Readonly<MovesProps>) {
  const t = useT();
  const s = useStyles(sDefinition);
  return STEPS[status].map((step) => (
    <Button
      key={step.next}
      variant={step.lead ? 'primary' : 'glass'}
      icon={step.icon}
      label={t(step.label)}
      onPress={() => move(step.next)}
      loading={step.lead && busy}
      disabled={!step.lead && busy}
      style={s.flex1}
    />
  ));
}

function Triage({ onDelete, ...moves }: Readonly<MovesProps & { onDelete: () => void }>) {
  const t = useT();
  return (
    <Row gap={10}>
      <Moves {...moves} />
      <IconButton
        control="md"
        icon="trash"
        label={t('reports.actionDelete')}
        onPress={onDelete}
        disabled={moves.busy}
      />
    </Row>
  );
}

function useTriage(initial: Report, actions: ReportActions, close: () => void) {
  const [report, setReport] = useState(initial);
  const [busy, setBusy] = useState(false);
  const move = (next: ReportStatus) => {
    setBusy(true);
    void actions[MOVE[next]](report)
      .then(() => setReport({ ...report, status: next }))
      .catch(() => undefined)
      .finally(() => setBusy(false));
  };
  const remove = () => {
    void actions.remove(report).catch(() => undefined);
    close();
  };
  return { report, busy, move, remove };
}

/** One report, opened from the queue: what was reported, by whom, a link to the
 *  title, and the triage actions when the viewer may take them. Open with
 *  `ReportDrawer.call({ report, canManage, actions })`; the queue behind keeps
 *  refreshing while it is open. */
export const ReportDrawer = createCallable<{
  report: Report;
  canManage: boolean;
  actions: ReportActions;
}>(({ call, report: initial, canManage, actions }) => {
  const s = useStyles(sDefinition);
  const close = () => call.end();
  const { report, busy, move, remove } = useTriage(initial, actions, close);
  return (
    <Drawer.Root
      open={!call.ended}
      onClose={close}
      title={report.subjectTitle}
      panelStyle={s.drawerFill}
    >
      <Drawer.Header>
        <Identity report={report} />
      </Drawer.Header>
      <Drawer.Panel>
        <Box>
          <Reporter report={report} />
          <Message message={report.message} />
          <TitleLink report={report} onFollow={close} />
        </Box>
      </Drawer.Panel>
      {canManage ? (
        <Drawer.Footer>
          <Triage status={report.status} busy={busy} move={move} onDelete={remove} />
        </Drawer.Footer>
      ) : null}
    </Drawer.Root>
  );
}, 400);

const sDefinition = styles({ drawerFill: { bg: 'bg' }, flex1: { flex: true } });
