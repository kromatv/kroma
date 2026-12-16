import { type ReactNode, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import type { IconName } from '#ui/components/atoms/icon';
import { Skeleton } from '#ui/components/atoms/skeleton';
import { Text } from '#ui/components/atoms/text';
import { CONTROL } from '#ui/lib/field/field-shell';
import { Sidebar } from './sidebar.component';

export const noop = () => {};

interface Team {
  name: string;
  icon: IconName;
  plan: string;
}

interface Section {
  title: string;
  icon: IconName;
  open?: boolean;
  items: readonly string[];
}

interface Project {
  name: string;
  icon: IconName;
}

export const USER = { name: 'shadcn', email: 'm@example.com' };

export const TEAMS: readonly Team[] = [
  { name: 'Acme Inc', icon: 'stack-2', plan: 'Enterprise' },
  { name: 'Acme Corp.', icon: 'wave-sine', plan: 'Startup' },
  { name: 'Evil Corp.', icon: 'command', plan: 'Free' },
];

export const NAV_MAIN: readonly Section[] = [
  {
    title: 'Playground',
    icon: 'terminal-2',
    open: true,
    items: ['History', 'Starred', 'Settings'],
  },
  { title: 'Models', icon: 'robot', items: ['Genesis', 'Explorer', 'Quantum'] },
  {
    title: 'Documentation',
    icon: 'book',
    items: ['Introduction', 'Get Started', 'Tutorials', 'Changelog'],
  },
  { title: 'Settings', icon: 'settings', items: ['General', 'Team', 'Billing', 'Limits'] },
];

export const PROJECTS: readonly Project[] = [
  { name: 'Design Engineering', icon: 'frame' },
  { name: 'Sales & Marketing', icon: 'chart-pie' },
  { name: 'Travel', icon: 'map' },
];

export function Frame({ w, children }: Readonly<{ w?: number; children: ReactNode }>) {
  return (
    <Box h={540} w={w} radius="lg" border="border" overflow="hidden" bg="bg">
      {children}
    </Box>
  );
}

export function Page({ trail = 'Building Your Application' }: Readonly<{ trail?: string }>) {
  return (
    <Box flex minH={0}>
      <Box row align="center" gap={8} px={12} py={10}>
        <Sidebar.Trigger />
        <Text variant="label" color="textMuted">
          {trail}
        </Text>
      </Box>
      <Box flex p={16} gap={16}>
        <Box row gap={16}>
          <Box flex h={96} radius="lg" bg="surface2" />
          <Box flex h={96} radius="lg" bg="surface2" />
          <Box flex h={96} radius="lg" bg="surface2" />
        </Box>
        <Box flex radius="lg" bg="surface2" />
      </Box>
    </Box>
  );
}

const SKELETON_WIDTHS = ['72%', '58%', '84%', '64%', '76%'] as const;

export function RowSkeleton({ width }: Readonly<{ width: `${number}%` }>) {
  const m = CONTROL.sm;
  return (
    <Box row align="center" gap={8} h={m.height} px={11}>
      <Skeleton w={18} h={18} radius="sm" />
      <Skeleton w={width} h={12} />
    </Box>
  );
}

export function LoadingSidebar() {
  return (
    <Frame>
      <Sidebar.Root>
        <Sidebar.Aside>
          <Sidebar.Panel>
            <Sidebar.Group>
              <Sidebar.GroupLabel>Projects</Sidebar.GroupLabel>
              {SKELETON_WIDTHS.map((width) => (
                <RowSkeleton key={width} width={width} />
              ))}
            </Sidebar.Group>
          </Sidebar.Panel>
        </Sidebar.Aside>
        <Page />
      </Sidebar.Root>
    </Frame>
  );
}

export function ControlledSidebar() {
  const [open, setOpen] = useState(false);
  return (
    <Frame>
      <Sidebar.Root collapsible="icon" open={open} onOpenChange={setOpen}>
        <Sidebar.Aside>
          <Sidebar.Panel>
            <Sidebar.Group>
              <Sidebar.GroupLabel>Projects</Sidebar.GroupLabel>
              {PROJECTS.map((project) => (
                <Sidebar.Item key={project.name} icon={project.icon} onPress={noop}>
                  {project.name}
                </Sidebar.Item>
              ))}
            </Sidebar.Group>
          </Sidebar.Panel>
        </Sidebar.Aside>
        <Box flex p={16} gap={12} align="flex-start">
          <Button label="Toggle Sidebar" size="sm" onPress={() => setOpen(!open)} />
          <Text color="textMuted">{open ? 'The sidebar is open.' : 'The sidebar is closed.'}</Text>
        </Box>
      </Sidebar.Root>
    </Frame>
  );
}
