import { useT } from '@kromatv/ui';
import {
  Button,
  CONTROL,
  IconButton,
  type IconName,
  Menu,
  PageHeader,
  Row,
  useBreakpoint,
  useEntryDefaults,
} from '@kromatv/ui/kit';
import { useToolbarRoom } from '#admin/shared/console/toolbar-room';

/** One thing a console page lets its reader do from its header or toolbar. */
export interface PageAction {
  label: string;
  icon?: IconName;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  pressed?: boolean;
}

interface PageActionsProps {
  primary?: PageAction;
  more?: readonly PageAction[];
}

type Tone = 'primary' | 'glass';

const NONE: readonly PageAction[] = [];
const HEADER_DISC = 44;

function pressOf(action: PageAction) {
  return {
    label: action.label,
    icon: action.icon,
    onPress: action.onPress,
    disabled: action.disabled,
    pressed: action.pressed,
  };
}

function idle(action: PageAction): boolean {
  return action.disabled === true || action.loading === true;
}

function WideActions({ primary, more = NONE }: Readonly<PageActionsProps>) {
  return (
    <>
      {more.map((action) => (
        <Button
          key={action.label}
          variant={action.pressed === undefined ? 'glass' : 'outline'}
          active={action.pressed}
          loading={action.loading}
          {...pressOf(action)}
        />
      ))}
      {primary ? <Button loading={primary.loading} {...pressOf(primary)} /> : null}
    </>
  );
}

function CompactAction({ action, tone }: Readonly<{ action: PageAction; tone: Tone }>) {
  const { size } = useEntryDefaults();
  const room = useToolbarRoom();
  if (room === 'tight' && action.icon) {
    return (
      <IconButton
        variant={tone}
        control={size}
        active={action.pressed}
        busy={action.loading}
        {...pressOf(action)}
        disabled={idle(action)}
      />
    );
  }
  const { icon, ...press } = pressOf(action);
  if (room === 'header' && icon) {
    return <PageHeader.Action variant={tone} icon={icon} loading={action.loading} {...press} />;
  }
  return <Button size="sm" variant={tone} loading={action.loading} {...press} />;
}

function MoreMenu({ actions }: Readonly<{ actions: readonly PageAction[] }>) {
  const t = useT();
  const { size } = useEntryDefaults();
  const diameters = { tight: CONTROL[size].height, header: HEADER_DISC, roomy: CONTROL.sm.height };
  const diameter = diameters[useToolbarRoom()];
  return (
    <Menu.Root label={t('admin.toolbar.more')} align="end">
      <Menu.Trigger icon="dots" variant="glass" diameter={diameter} />
      {actions.map((action) => (
        <Menu.Item
          key={action.label}
          icon={action.icon}
          disabled={idle(action)}
          onSelect={action.onPress}
        >
          {action.label}
        </Menu.Item>
      ))}
    </Menu.Root>
  );
}

interface CompactSplit {
  shown: PageAction | undefined;
  tone: Tone;
  menu: readonly PageAction[];
}

function compactSplit({ primary, more = NONE }: PageActionsProps): CompactSplit {
  if (primary) {
    return { shown: primary, tone: 'primary', menu: more };
  }
  if (more.length === 1) {
    return { shown: more[0], tone: 'glass', menu: NONE };
  }
  return { shown: undefined, tone: 'glass', menu: more };
}

function CompactActions(props: Readonly<PageActionsProps>) {
  const { shown, tone, menu } = compactSplit(props);
  return (
    <Row gap={8} align="center" shrink={0}>
      {shown ? <CompactAction action={shown} tone={tone} /> : null}
      {menu.length > 0 ? <MoreMenu actions={menu} /> : null}
    </Row>
  );
}

/** A console page's actions. Where there is room each is a button, `primary`
 *  last and filled; on a phone they keep to one line, down to their glyphs in
 *  the header or beside a search field, `more` behind one menu, or as a button
 *  of its own when it is the only one. */
export function PageActions(props: Readonly<PageActionsProps>) {
  if (useBreakpoint() === 'base') {
    return <CompactActions {...props} />;
  }
  return <WideActions {...props} />;
}
