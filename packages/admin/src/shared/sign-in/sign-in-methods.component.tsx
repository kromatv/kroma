import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  IconButton,
  type IconName,
  IconWell,
  ListRow,
  Menu,
  Row,
  Switch,
  useBreakpoint,
} from '@kromatv/ui/kit';
import type { BuiltInForm } from '#admin/shared/sign-in/sign-in-form';

const BUILT_IN: Record<
  BuiltInForm['kind'],
  { icon: IconName; label: MessageKey; hint: MessageKey }
> = {
  password: {
    icon: 'lock',
    label: 'admin.signInPassword',
    hint: 'admin.signInPasswordHint',
  },
  passkey: {
    icon: 'fingerprint',
    label: 'admin.signInPasskeys',
    hint: 'admin.signInPasskeysHint',
  },
};

/** Where a method sits in the list: whether it can go up or down, and how it
 * moves one place. */
export interface Place {
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
}

interface MoveProps extends Place {
  name: string;
}

function MoveMenu({ name, first, last, onMove }: Readonly<MoveProps>) {
  const t = useT();
  return (
    <Menu.Root label={t('admin.toolbar.more')} align="end">
      <Menu.Trigger icon="dots" variant="ghost" diameter={36} />
      <Menu.Item icon="arrow-up" disabled={first} onSelect={() => onMove(-1)}>
        {t('admin.signInMoveUp', { name })}
      </Menu.Item>
      <Menu.Item icon="arrow-down" disabled={last} onSelect={() => onMove(1)}>
        {t('admin.signInMoveDown', { name })}
      </Menu.Item>
    </Menu.Root>
  );
}

function MoveArrows({ name, first, last, onMove }: Readonly<MoveProps>) {
  const t = useT();
  return (
    <Row gap={2} shrink={0}>
      <IconButton
        variant="ghost"
        diameter={30}
        glyph={16}
        icon="arrow-up"
        label={t('admin.signInMoveUp', { name })}
        disabled={first}
        onPress={() => onMove(-1)}
      />
      <IconButton
        variant="ghost"
        diameter={30}
        glyph={16}
        icon="arrow-down"
        label={t('admin.signInMoveDown', { name })}
        disabled={last}
        onPress={() => onMove(1)}
      />
    </Row>
  );
}

/** What moves a method one place up or down the sign-in screen: two arrows, or
 * one menu on a phone, where the arrows would take the room of the name. A way
 * that leads nowhere is off. */
export function MoveButtons(props: Readonly<MoveProps>) {
  return useBreakpoint() === 'base' ? <MoveMenu {...props} /> : <MoveArrows {...props} />;
}

interface BuiltInRowProps extends Place {
  method: BuiltInForm;
  locked?: boolean;
  onEnabled: (enabled: boolean) => void;
}

function BuiltInControls({ method, locked, onEnabled, ...place }: Readonly<BuiltInRowProps>) {
  const name = useT()(BUILT_IN[method.kind].label);
  return (
    <>
      <MoveButtons name={name} {...place} />
      <Switch
        checked={method.enabled}
        onCheckedChange={onEnabled}
        label={name}
        disabled={locked && method.enabled}
      />
    </>
  );
}

/** A built-in method in the list: what it is, its place, and its switch.
 * `locked` holds the switch on and says why, for the password while turning
 * it off would be refused. */
export function BuiltInRow(props: Readonly<BuiltInRowProps>) {
  const t = useT();
  const phone = useBreakpoint() === 'base';
  const { method, locked } = props;
  const { icon, label, hint } = BUILT_IN[method.kind];
  return (
    <ListRow.Line>
      {phone ? null : (
        <ListRow.Leading>
          <IconWell name={icon} size="sm" tone="accent" />
        </ListRow.Leading>
      )}
      <ListRow.Label>{t(label)}</ListRow.Label>
      <ListRow.Hint>
        {t(locked && method.enabled ? 'admin.signInPasswordLocked' : hint)}
      </ListRow.Hint>
      <ListRow.Trailing>
        <BuiltInControls {...props} />
      </ListRow.Trailing>
    </ListRow.Line>
  );
}
