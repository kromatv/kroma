import type { ReactNode, Ref } from 'react';
import type { StyleProp, View, ViewStyle } from 'react-native';
import { Box, Row } from '#ui/components/atoms/box';
import { delegateOf, Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { type StyleDecl, svFor } from '#ui/core';
import { currentMark } from '#ui/lib/a11y/control-role';
import { bySize, CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partContext } from '#ui/lib/parts/part-context';
import { useTDefault } from '#ui/services/i18n';

const breadcrumbVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: { row: true, align: 'center', ':hover': { bg: 'tint/8' }, ':press': { bg: 'tint/14' } },
    label: {
      font: 'ui',
      color: 'textMuted',
      ':hover': { color: 'text' },
      ':focus': { color: 'text' },
    },
    icon: { color: 'textMuted' },
  },
  variants: {
    size: bySize((m) => ({
      root: {
        gap: Math.round(m.gap / 3),
        px: Math.round(m.gap / 2),
        py: Math.round(m.gap / 4),
        radius: m.radius,
      },
      label: { fontSize: m.fontSize, lineHeight: m.line },
      icon: { size: Math.round(m.fontSize * 1.1) },
    })),
    current: {
      true: { label: { color: 'text', fontWeight: '500' } },
    },
  },
  defaults: { size: 'md', current: false },
});

const [Context, useBreadcrumb] = partContext<ControlSize>('Breadcrumb.Root');

interface BreadcrumbRootProps {
  /** Names the navigation landmark, defaulting to the translated "Breadcrumb". */
  label?: string;
  /** The control shell's size, defaulting to the app's. */
  size?: ControlSize;
  /** The <Breadcrumb.Item>s, with a <Breadcrumb.Separator> between each two. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * The path to the page being shown, one crumb per level above it.
 *
 * ```tsx
 * <Breadcrumb.Root>
 *   <Breadcrumb.Item>
 *     <Breadcrumb.Link onPress={goHome}>Home</Breadcrumb.Link>
 *   </Breadcrumb.Item>
 *   <Breadcrumb.Separator />
 *   <Breadcrumb.Item>
 *     <Breadcrumb.Page>Breadcrumb</Breadcrumb.Page>
 *   </Breadcrumb.Item>
 * </Breadcrumb.Root>
 * ```
 */
function Root({ label, size, children, style }: Readonly<BreadcrumbRootProps>) {
  const t = useTDefault();
  const entryDefaults = useEntryDefaults();
  const shell = size ?? entryDefaults.size;
  return (
    <Context value={shell}>
      <FocusRegion>
        <Box role="navigation" accessibilityLabel={label ?? t('breadcrumb.label')} style={style}>
          <Row role="list" wrap align="center" gap={Math.round(CONTROL[shell].gap / 4)}>
            {children}
          </Row>
        </Box>
      </FocusRegion>
    </Context>
  );
}

/** One level of the path: a <Breadcrumb.Link>, a <Breadcrumb.Page>, or a menu
 *  whose trigger is a link. */
function Item({ children }: Readonly<{ children: ReactNode }>) {
  useBreadcrumb('Item');
  return (
    <Box row align="center" role="listitem">
      {children}
    </Box>
  );
}

interface BreadcrumbLinkProps {
  /** The crumb's name in plain text, or a face such as <Breadcrumb.Ellipsis />,
   *  which then needs a `label`. */
  children: ReactNode;
  /** Names the crumb and draws nothing; defaults to its plain text. */
  label?: string;
  onPress?: () => void;
  /** A destination outside the app: an `<a href>` on the browser targets. */
  href?: string;
  /** Renders onto the one element `children` names, a router's link, whose own
   *  children are then the crumb's name. A D-pad still runs `onPress`. */
  asChild?: boolean;
  /** Given, the crumb opens something, as a <Menu.Trigger>'s `bind` hands it: it
   *  announces as a button, and a name in plain text draws a chevron after it. */
  expanded?: boolean;
  ref?: Ref<View>;
}

/** A level above the current page: one focus stop that goes there. */
function Link({ children, label, expanded, asChild, ...link }: Readonly<BreadcrumbLinkProps>) {
  const size = useBreadcrumb('Link');
  const delegate = delegateOf(asChild, children);
  const name = typeof delegate.content === 'string' ? delegate.content : undefined;
  return (
    <Focusable
      {...link}
      asChild={asChild}
      role={expanded === undefined ? 'link' : 'button'}
      label={label ?? nameOf(delegate.content)}
      expanded={expanded}
      sv={breadcrumbVariants}
      vars={{ size }}
    >
      {(state) =>
        delegate.wrap(
          name === undefined ? (
            delegate.content
          ) : (
            <>
              <Text style={state.slots.label}>{name}</Text>
              {expanded === undefined ? null : <Icon name="chevron-down" {...state.slots.icon} />}
            </>
          ),
        )
      }
    </Focusable>
  );
}

/** The crumb for the page being shown. Announced as the current page, and never
 *  pressable: a link to where the reader already is goes nowhere. */
function Page({ children }: Readonly<{ children: ReactNode }>) {
  const size = useBreadcrumb('Page');
  const slots = breadcrumbVariants({ size, current: true });
  return (
    <Box style={slots.root}>
      <Text {...currentMark('page')} style={slots.label}>
        {children}
      </Text>
    </Box>
  );
}

interface BreadcrumbSeparatorProps {
  /** The glyph between two crumbs, defaulting to `chevron-right`, which turns
   *  round in a language written right to left. */
  icon?: IconName;
}

/** What stands between two crumbs. A face: assistive tech hears the list. */
function Separator({ icon = 'chevron-right' }: Readonly<BreadcrumbSeparatorProps>) {
  const size = useBreadcrumb('Separator');
  return (
    <Box center aria-hidden>
      <Icon name={icon} size={Math.round(CONTROL[size].fontSize)} color="textDim" />
    </Box>
  );
}

/** The mark for the levels a long path leaves out. A face: give it to a
 *  <Breadcrumb.Link> that opens a menu of them, named by its `label`. */
function Ellipsis() {
  const size = useBreadcrumb('Ellipsis');
  const metrics = CONTROL[size];
  return (
    <Box center minW={metrics.line} minH={metrics.line} aria-hidden>
      <Icon name="dots" size={Math.round(metrics.fontSize * 1.2)} color="textMuted" />
    </Box>
  );
}

const Breadcrumb = { Root, Item, Link, Page, Separator, Ellipsis };

export type { BreadcrumbLinkProps, BreadcrumbRootProps, BreadcrumbSeparatorProps };
export { Breadcrumb, breadcrumbVariants };
