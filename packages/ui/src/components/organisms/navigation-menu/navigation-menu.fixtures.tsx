import { Grid } from '#ui/components/atoms/grid';
import type { IconName } from '#ui/components/atoms/icon';
import type { ControlSize } from '#ui/lib/field/field-shell';
import type { SurfaceWidth } from '#ui/lib/surface/surface-shell';
import { NavigationMenu } from './navigation-menu.component';

interface Destination {
  title: string;
  hint: string;
}

const GETTING_STARTED: readonly Destination[] = [
  { title: 'Introduction', hint: 'Re-usable components built with Tailwind CSS.' },
  { title: 'Installation', hint: 'How to install dependencies and structure your app.' },
  { title: 'Typography', hint: 'Styles for headings, paragraphs, lists...etc' },
];

const COMPONENTS: readonly Destination[] = [
  {
    title: 'Alert Dialog',
    hint: 'A modal dialog that interrupts the user with important content and expects a response.',
  },
  { title: 'Hover Card', hint: 'For sighted users to preview content available behind a link.' },
  {
    title: 'Progress',
    hint: 'Displays an indicator showing the completion progress of a task, typically displayed as a progress bar.',
  },
  { title: 'Scroll-area', hint: 'Visually or semantically separates content.' },
  {
    title: 'Tabs',
    hint: 'A set of layered sections of content, known as tab panels, that are displayed one at a time.',
  },
  {
    title: 'Tooltip',
    hint: 'A popup that displays information related to an element when the element receives keyboard focus or the mouse hovers over it.',
  },
];

const LIST: readonly Destination[] = [
  { title: 'Components', hint: 'Browse all components in the library.' },
  { title: 'Documentation', hint: 'Learn how to use the library.' },
  { title: 'Blog', hint: 'Read our latest blog posts.' },
];

const SIMPLE: readonly string[] = ['Components', 'Documentation', 'Blocks'];

const WITH_ICON: readonly { title: string; icon: IconName }[] = [
  { title: 'Backlog', icon: 'alert-circle' },
  { title: 'To Do', icon: 'circle-dashed' },
  { title: 'Done', icon: 'circle-check' },
];

const noop = () => {};

function Described({ destination }: Readonly<{ destination: Destination }>) {
  return (
    <NavigationMenu.Link onPress={noop}>
      <NavigationMenu.Label>{destination.title}</NavigationMenu.Label>
      <NavigationMenu.Hint>{destination.hint}</NavigationMenu.Hint>
    </NavigationMenu.Link>
  );
}

function Panel({
  value,
  trigger,
  width,
  destinations,
}: Readonly<{
  value: string;
  trigger: string;
  width: SurfaceWidth;
  destinations: readonly Destination[];
}>) {
  return (
    <NavigationMenu.Item value={value}>
      <NavigationMenu.Trigger>{trigger}</NavigationMenu.Trigger>
      <NavigationMenu.Popup width={width}>
        {destinations.map((destination) => (
          <Described key={destination.title} destination={destination} />
        ))}
      </NavigationMenu.Popup>
    </NavigationMenu.Item>
  );
}

function Components() {
  return (
    <NavigationMenu.Item value="components">
      <NavigationMenu.Trigger>Components</NavigationMenu.Trigger>
      <NavigationMenu.Popup width="md">
        <Grid columns={2} gap={6}>
          {COMPONENTS.map((destination) => (
            <Described key={destination.title} destination={destination} />
          ))}
        </Grid>
      </NavigationMenu.Popup>
    </NavigationMenu.Item>
  );
}

function Simple() {
  return (
    <NavigationMenu.Item value="simple">
      <NavigationMenu.Trigger>Simple</NavigationMenu.Trigger>
      <NavigationMenu.Popup>
        {SIMPLE.map((title) => (
          <NavigationMenu.Link key={title} onPress={noop}>
            {title}
          </NavigationMenu.Link>
        ))}
      </NavigationMenu.Popup>
    </NavigationMenu.Item>
  );
}

function WithIcon() {
  return (
    <NavigationMenu.Item value="with-icon">
      <NavigationMenu.Trigger>With Icon</NavigationMenu.Trigger>
      <NavigationMenu.Popup>
        {WITH_ICON.map((entry) => (
          <NavigationMenu.Link key={entry.title} icon={entry.icon} onPress={noop}>
            {entry.title}
          </NavigationMenu.Link>
        ))}
      </NavigationMenu.Popup>
    </NavigationMenu.Item>
  );
}

export function NavigationMenuDemo({ size }: Readonly<{ size?: ControlSize }>) {
  return (
    <NavigationMenu.Root label="Documentation" size={size}>
      <Panel
        value="getting-started"
        trigger="Getting started"
        width="sm"
        destinations={GETTING_STARTED}
      />
      <Components />
      <NavigationMenu.Item>
        <NavigationMenu.Link onPress={noop}>Docs</NavigationMenu.Link>
      </NavigationMenu.Item>
      <Panel value="list" trigger="List" width="xs" destinations={LIST} />
      <Simple />
      <WithIcon />
    </NavigationMenu.Root>
  );
}
