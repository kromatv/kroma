import type { SetupLine, SetupState } from '@kromatv/client/setup';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Icon, IconButton, type IconName, ListRow, Row, Section } from '@kromatv/ui/kit';
import { AdminLink, type AdminPath, type AdminTarget } from '#admin/shared/platform/admin-platform';
import { useSetupChecklist } from '#admin/features/setup/use-setup-checklist.hook';

const LINE = {
  import: { icon: 'arrows-exchange', name: 'setup.stepImport', hint: 'admin.setupLineImport' },
  media: { icon: 'folder', name: 'setup.stepMedia', hint: 'admin.setupLineMedia' },
  modules: { icon: 'download', name: 'setup.stepModules', hint: 'admin.setupLineModules' },
  people: { icon: 'users', name: 'setup.stepPeople', hint: 'admin.setupLinePeople' },
  backups: { icon: 'archive', name: 'setup.stepBackups', hint: 'admin.setupLineBackups' },
  privacy: { icon: 'shield-check', name: 'setup.stepPrivacy', hint: 'admin.setupLinePrivacy' },
} as const satisfies Record<SetupLine, { icon: IconName; name: MessageKey; hint: MessageKey }>;

const CONSOLE_PAGE: Readonly<Record<SetupLine, AdminPath>> = {
  import: '/admin/import',
  media: '/admin/libraries',
  modules: '/admin/modules',
  people: '/admin/users',
  backups: '/admin/backup',
  privacy: '/admin/general',
};

/** Where a line of the checklist opens, given the setup that left it. */
export type SetupLineTarget = (line: SetupLine, setup: SetupState) => AdminTarget;

const consolePage: SetupLineTarget = (line) => ({ to: CONSOLE_PAGE[line] });

interface LineProps {
  line: SetupLine;
  target: AdminTarget;
  onDismiss: (line: SetupLine) => void;
}

function ChecklistLine({ line, target, onDismiss }: Readonly<LineProps>) {
  const t = useT();
  const words = LINE[line];
  return (
    <ListRow.Root icon={words.icon} chevron={false}>
      <ListRow.Label>{t(words.name)}</ListRow.Label>
      <ListRow.Hint>{t(words.hint)}</ListRow.Hint>
      <ListRow.Trailing>
        <Row gap={8} align="center">
          <AdminLink {...target}>
            <IconButton control="sm" label={t('admin.setupLineOpen')}>
              <Icon name="arrow-right" size={15} />
            </IconButton>
          </AdminLink>
          <IconButton
            variant="ghost"
            control="sm"
            label={t('admin.setupLineDismiss', { name: t(words.name) })}
            onPress={() => onDismiss(line)}
          >
            <Icon name="x" size={15} />
          </IconButton>
        </Row>
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** What an ended setup left for later, one line per step not done. A line
 *  opens where `lineTarget` says, the console page that does its step unless
 *  the shell has a setup of its own to send it to, or leaves for good, and the
 *  list goes once it is empty. */
export function SetupChecklist({
  lineTarget = consolePage,
}: Readonly<{ lineTarget?: SetupLineTarget }>) {
  const t = useT();
  const { setup, dismiss } = useSetupChecklist();
  if (!setup) {
    return null;
  }
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.setupChecklistTitle')}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        {setup.checklist.map((line) => (
          <ChecklistLine
            key={line}
            line={line}
            target={lineTarget(line, setup)}
            onDismiss={(dismissed) => void dismiss(dismissed)}
          />
        ))}
      </ListRow.Group>
    </Section.Root>
  );
}
