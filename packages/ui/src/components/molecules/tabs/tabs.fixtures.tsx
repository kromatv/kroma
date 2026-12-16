import { Box } from '#ui/components/atoms/box';
import { Surface } from '#ui/components/atoms/surface';
import { Text } from '#ui/components/atoms/text';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { Tabs, type TabsOrientation, type TabsVariant } from './tabs.component';

interface CardProps {
  title: string;
  description: string;
  children: string;
}

function Card({ title, description, children }: Readonly<CardProps>) {
  return (
    <Surface gap={16}>
      <Box gap={6}>
        <Text variant="cardTitle">{title}</Text>
        <Text variant="meta" color="textMuted">
          {description}
        </Text>
      </Box>
      <Text variant="meta" color="textMuted">
        {children}
      </Text>
    </Surface>
  );
}

interface ProjectProps {
  variant?: TabsVariant;
  size?: ControlSize;
  orientation?: TabsOrientation;
}

const SECTIONS = [
  {
    value: 'overview',
    title: 'Overview',
    description:
      'View your key metrics and recent project activity. Track progress across all your active projects.',
    body: 'You have 12 active projects and 3 pending tasks.',
  },
  {
    value: 'analytics',
    title: 'Analytics',
    description:
      'Track performance and user engagement metrics. Monitor trends and identify growth opportunities.',
    body: 'Page views are up 25% compared to last month.',
  },
  {
    value: 'reports',
    title: 'Reports',
    description:
      'Generate and download your detailed reports. Export data in multiple formats for analysis.',
    body: 'You have 5 reports ready and available to export.',
  },
  {
    value: 'settings',
    title: 'Settings',
    description:
      'Manage your account preferences and options. Customize your experience to fit your needs.',
    body: 'Configure notifications, security, and themes.',
  },
] as const;

export function Project({ variant, size, orientation }: Readonly<ProjectProps>) {
  return (
    <Tabs.Root label="Project" defaultValue="overview" size={size} orientation={orientation}>
      <Tabs.List variant={variant}>
        {SECTIONS.map((section) => (
          <Tabs.Item key={section.value} value={section.value}>
            <Tabs.Label>{section.title}</Tabs.Label>
          </Tabs.Item>
        ))}
      </Tabs.List>
      {SECTIONS.map((section) => (
        <Tabs.Panel key={section.value} value={section.value}>
          <Card title={section.title} description={section.description}>
            {section.body}
          </Card>
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}

export function Line() {
  return (
    <Tabs.Root label="Project" defaultValue="overview">
      <Tabs.List variant="line">
        <Tabs.Item value="overview">
          <Tabs.Label>Overview</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="analytics">
          <Tabs.Label>Analytics</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="reports">
          <Tabs.Label>Reports</Tabs.Label>
        </Tabs.Item>
      </Tabs.List>
    </Tabs.Root>
  );
}

export function Vertical() {
  return (
    <Tabs.Root label="Account" defaultValue="account" orientation="vertical">
      <Tabs.List>
        <Tabs.Item value="account">
          <Tabs.Label>Account</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="password">
          <Tabs.Label>Password</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="notifications">
          <Tabs.Label>Notifications</Tabs.Label>
        </Tabs.Item>
      </Tabs.List>
    </Tabs.Root>
  );
}

export function Disabled() {
  return (
    <Tabs.Root label="Sections" defaultValue="home">
      <Tabs.List>
        <Tabs.Item value="home">
          <Tabs.Label>Home</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="settings" disabled>
          <Tabs.Label>Disabled</Tabs.Label>
        </Tabs.Item>
      </Tabs.List>
    </Tabs.Root>
  );
}

export function Icons() {
  return (
    <Tabs.Root label="View" defaultValue="preview">
      <Tabs.List>
        <Tabs.Item value="preview" icon="app-window">
          <Tabs.Label>Preview</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="code" icon="code">
          <Tabs.Label>Code</Tabs.Label>
        </Tabs.Item>
      </Tabs.List>
    </Tabs.Root>
  );
}
