import { type ReactNode, useContext } from 'react';
import { Box } from '#ui/components/atoms/box';
import { delegateOf, Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partContext } from '#ui/lib/parts/part-context';
import { PanelContext, useNavigationMenu } from './navigation-menu-context';
import { type NavigationMenuSlots, navigationMenuVariants } from './navigation-menu-variants';

const [LinkContext, useLinkFace] = partContext<NavigationMenuSlots>('NavigationMenu.Link');

interface NavigationMenuLinkProps {
  /** The destination in plain text, or a <NavigationMenu.Label> with a
   *  <NavigationMenu.Hint> under it. */
  children: ReactNode;
  /** Names the link and draws nothing; defaults to its plain text. */
  label?: string;
  icon?: IconName;
  /** What a press does. A link in a panel closes the panel as well. */
  onPress?: () => void;
  /** A destination outside the app: an `<a href>` on the browser targets. */
  href?: string;
  /** Renders onto the one element `children` names, a router's link, whose own
   *  children are then the link's face. A D-pad still runs `onPress`. */
  asChild?: boolean;
}

function face(content: ReactNode, slots: NavigationMenuSlots): ReactNode {
  if (typeof content === 'string') {
    return <Text style={slots.label}>{content}</Text>;
  }
  return (
    <Box flex minW={0} gap={4}>
      {content}
    </Box>
  );
}

function useLinkPress(onPress: (() => void) | undefined) {
  const { size, setValue } = useNavigationMenu('Link');
  const panel = useContext(PanelContext);
  const go = () => {
    onPress?.();
    if (panel) {
      setValue('', 'link');
    }
  };
  return { size, panel, go };
}

/** A destination: a row of the panel it sits in, or an entry of the bar itself
 *  beside the triggers. One focus stop either way. */
function Link({ children, label, icon, onPress, ...link }: Readonly<NavigationMenuLinkProps>) {
  const { size, panel, go } = useLinkPress(onPress);
  const delegate = delegateOf(link.asChild, children);
  return (
    <Focusable
      role="link"
      label={label ?? nameOf(delegate.content)}
      {...link}
      onPress={go}
      sv={navigationMenuVariants}
      vars={{ size, panel }}
    >
      {(state) =>
        delegate.wrap(
          <LinkContext value={state.slots}>
            {icon ? <Icon name={icon} {...state.slots.icon} /> : null}
            {face(delegate.content, state.slots)}
          </LinkContext>,
        )
      }
    </Focusable>
  );
}

/** The link's title; its plain text is the link's accessible name. */
function Label({ children }: Readonly<{ children: ReactNode }>) {
  const slots = useLinkFace('Label');
  return (
    <Text style={slots.label} lines={1}>
      {children}
    </Text>
  );
}

/** The quieter lines under the title: what is behind the link. Two at most. */
function Hint({ children }: Readonly<{ children: ReactNode }>) {
  useLinkFace('Hint');
  const { size } = useNavigationMenu('Hint');
  return (
    <Text variant={size === 'tv' ? 'body' : 'meta'} color="textDim" lines={2}>
      {children}
    </Text>
  );
}

export type { NavigationMenuLinkProps };
export { Hint, Label, Link };
