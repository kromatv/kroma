import {
  Button,
  ContextMenu,
  ControlGroup,
  Group,
  Host,
  RNHostView,
  Section,
} from '@expo/ui/swift-ui';
import { background, contentShape, shapes } from '@expo/ui/swift-ui/modifiers';
import type { TileHold } from '@kromatv/app';
import { onPaper, useTheme } from '@kromatv/ui/kit';
import { radius } from '#mobile/lib/theme';
import { type QuickAction, type QuickActions, useQuickActions } from './quick-actions.hook';
import type { PhoneTitleMenuProps } from './title-menu-props';

function ActionButton({ action }: Readonly<{ action: QuickAction }>) {
  return <Button label={action.label} systemImage={action.symbol} onPress={action.run} />;
}

function MenuItems({ actions }: Readonly<{ actions: QuickActions }>) {
  return (
    <>
      <Section>
        <ActionButton action={actions.lead} />
      </Section>
      {actions.rating.length > 0 ? (
        <ControlGroup>
          {actions.rating.map((action) => (
            <ActionButton key={action.id} action={action} />
          ))}
        </ControlGroup>
      ) : null}
      <Section>
        {actions.marks.map((action) => (
          <ActionButton key={action.id} action={action} />
        ))}
      </Section>
      <Section>
        <ActionButton action={actions.report} />
      </Section>
    </>
  );
}

const LIFT_STARTS_MS = 150;

const SYSTEM_MENU_HOLD: TileHold = { onLongPress: () => undefined, delayLongPress: LIFT_STARTS_MS };

function liftedOn(fill: string, corner: number) {
  const lifted = shapes.roundedRectangle({ cornerRadius: corner });
  return [background(fill, lifted), contentShape(lifted, 'contextMenuPreview')];
}

/** A tile the system lifts into its context menu when held, with its haptic,
 *  the title's quick actions under it. A finger still down once the lift has
 *  begun is a hold, so lifting it early opens nothing. */
export function TitleMenu({
  title,
  children,
  radius: corner = radius.sm,
}: Readonly<PhoneTitleMenuProps>) {
  const actions = useQuickActions(title);
  const theme = useTheme();
  const scheme = onPaper(theme) ? 'light' : 'dark';
  return (
    <Host colorScheme={scheme} ignoreSafeArea="all">
      <ContextMenu>
        <ContextMenu.Trigger>
          <Group modifiers={liftedOn(theme.colors.bg, corner)}>
            <RNHostView matchContents boundedByHost>
              <>{children(SYSTEM_MENU_HOLD)}</>
            </RNHostView>
          </Group>
        </ContextMenu.Trigger>
        <ContextMenu.Items>
          <MenuItems actions={actions} />
        </ContextMenu.Items>
      </ContextMenu>
    </Host>
  );
}
