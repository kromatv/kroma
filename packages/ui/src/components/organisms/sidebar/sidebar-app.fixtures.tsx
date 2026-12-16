import { type ReactNode, useState } from 'react';
import { Avatar } from '#ui/components/atoms/avatar';
import { Box } from '#ui/components/atoms/box';
import { Icon } from '#ui/components/atoms/icon';
import { IconWell } from '#ui/components/atoms/icon-well';
import { Kbd } from '#ui/components/atoms/kbd';
import { Text } from '#ui/components/atoms/text';
import { Menu, type MenuTriggerBind } from '#ui/components/organisms/menu';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { Sidebar, type SidebarCollapsible, type SidebarSide } from './sidebar.component';
import { NAV_MAIN, noop, Page, PROJECTS, TEAMS, USER } from './sidebar.fixtures';

interface SwitcherRow {
  mark: ReactNode;
  name: string;
  hint: string | undefined;
}

export function switcherRow({ mark, name, hint }: SwitcherRow) {
  return function row(bind: MenuTriggerBind) {
    return (
      <Sidebar.Item {...bind}>
        <Sidebar.Leading>{mark}</Sidebar.Leading>
        <Sidebar.Label>{name}</Sidebar.Label>
        <Sidebar.Hint>{hint}</Sidebar.Hint>
        <Sidebar.Trailing>
          <Icon name="selector" size={16} color="textDim" />
        </Sidebar.Trailing>
      </Sidebar.Item>
    );
  };
}

export function TeamSwitcher() {
  const [team, setTeam] = useState(TEAMS[0]?.name ?? '');
  const shown = TEAMS.find((each) => each.name === team);
  const mark = <IconWell name={shown?.icon ?? 'stack-2'} size="xs" tone="accent" />;
  return (
    <Menu.Root label="Teams" align="start">
      <Menu.Trigger render={switcherRow({ mark, name: team, hint: shown?.plan })} />
      <Menu.Group value={team} onValueChange={setTeam}>
        <Menu.GroupLabel>Teams</Menu.GroupLabel>
        {TEAMS.map((each, index) => (
          <Menu.Item key={each.name} value={each.name} icon={each.icon}>
            {each.name}
            <Menu.Trailing>
              <Kbd icon="command" />
              <Kbd>{String(index + 1)}</Kbd>
            </Menu.Trailing>
          </Menu.Item>
        ))}
      </Menu.Group>
      <Menu.Separator />
      <Menu.Item icon="plus" onSelect={noop}>
        Add team
      </Menu.Item>
    </Menu.Root>
  );
}

export function NavMain() {
  return (
    <Sidebar.Group>
      <Sidebar.GroupLabel>Platform</Sidebar.GroupLabel>
      {NAV_MAIN.map((section) => (
        <Sidebar.Submenu
          key={section.title}
          icon={section.icon}
          defaultExpanded={section.open === true}
        >
          <Sidebar.Label>{section.title}</Sidebar.Label>
          {section.items.map((item) => (
            <Sidebar.Item key={item} onPress={noop}>
              {item}
            </Sidebar.Item>
          ))}
        </Sidebar.Submenu>
      ))}
    </Sidebar.Group>
  );
}

function ProjectActions() {
  return (
    <Menu.Root label="More" align="start">
      <Menu.Trigger icon="dots" />
      <Menu.Item icon="folder" onSelect={noop}>
        View Project
      </Menu.Item>
      <Menu.Item icon="share-3" onSelect={noop}>
        Share Project
      </Menu.Item>
      <Menu.Separator />
      <Menu.Item icon="trash" onSelect={noop}>
        Delete Project
      </Menu.Item>
    </Menu.Root>
  );
}

export function NavProjects() {
  return (
    <Sidebar.Group>
      <Sidebar.GroupLabel>Projects</Sidebar.GroupLabel>
      {PROJECTS.map((project) => (
        <Sidebar.Item key={project.name} icon={project.icon} onPress={noop}>
          <Sidebar.Label>{project.name}</Sidebar.Label>
          <Sidebar.Actions>
            <ProjectActions />
          </Sidebar.Actions>
        </Sidebar.Item>
      ))}
      <Sidebar.Item icon="dots" onPress={noop}>
        More
      </Sidebar.Item>
    </Sidebar.Group>
  );
}

function Who() {
  return (
    <Box>
      <Text variant="label">{USER.name}</Text>
      <Text variant="meta" color="textDim">
        {USER.email}
      </Text>
    </Box>
  );
}

function accountEntries() {
  return [
    <Menu.Header key="who">
      <Box row align="center" gap={8}>
        <Avatar name={USER.name} size={30} />
        <Who />
      </Box>
    </Menu.Header>,
    <Menu.Separator key="pro-rule" />,
    <Menu.Item key="pro" icon="sparkles" onSelect={noop}>
      Upgrade to Pro
    </Menu.Item>,
    <Menu.Separator key="account-rule" />,
    <Menu.Item key="account" icon="rosette-discount-check" onSelect={noop}>
      Account
    </Menu.Item>,
    <Menu.Item key="billing" icon="credit-card" onSelect={noop}>
      Billing
    </Menu.Item>,
    <Menu.Item key="notifications" icon="bell" onSelect={noop}>
      Notifications
    </Menu.Item>,
    <Menu.Separator key="out-rule" />,
    <Menu.Item key="out" icon="logout" onSelect={noop}>
      Log out
    </Menu.Item>,
  ];
}

export function NavUser() {
  const mark = <Avatar name={USER.name} size={30} />;
  return (
    <Menu.Root label="Account" align="end">
      <Menu.Trigger render={switcherRow({ mark, name: USER.name, hint: USER.email })} />
      {accountEntries()}
    </Menu.Root>
  );
}

interface AppSidebarProps {
  collapsible?: SidebarCollapsible;
  side?: SidebarSide;
  size?: ControlSize;
  defaultOpen?: boolean;
}

export function AppSidebar({
  collapsible = 'icon',
  defaultOpen = true,
  ...shape
}: Readonly<AppSidebarProps>) {
  return (
    <Sidebar.Root collapsible={collapsible} defaultOpen={defaultOpen} {...shape}>
      <Sidebar.Aside>
        <Sidebar.Header>
          <TeamSwitcher />
        </Sidebar.Header>
        <Sidebar.Panel>
          <NavMain />
          <NavProjects />
        </Sidebar.Panel>
        <Sidebar.Footer>
          <NavUser />
        </Sidebar.Footer>
        <Sidebar.Handle />
      </Sidebar.Aside>
      <Page />
    </Sidebar.Root>
  );
}
