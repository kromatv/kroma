import { type ReactElement, useState } from 'react';
import { Icon } from '#ui/components/atoms/icon';
import { IconButton } from '#ui/components/atoms/icon-button';
import { IconWell } from '#ui/components/atoms/icon-well';
import { Menu } from '#ui/components/organisms/menu';
import { NavProjects, NavUser, switcherRow } from './sidebar-app.fixtures';
import { Sidebar } from './sidebar.component';
import { Frame, noop, Page } from './sidebar.fixtures';

const VERSIONS = ['1.0.1', '1.1.0-alpha', '2.0.0-beta1'] as const;

const DOCS = [
  { title: 'Getting Started', items: ['Installation', 'Project Structure'] },
  {
    title: 'Building Your Application',
    items: [
      'Routing',
      'Data Fetching',
      'Rendering',
      'Caching',
      'Styling',
      'Optimizing',
      'Configuring',
      'Testing',
      'Authentication',
      'Deploying',
      'Upgrading',
      'Examples',
    ],
  },
  {
    title: 'API Reference',
    items: [
      'Components',
      'File Conventions',
      'Functions',
      'next.config.js Options',
      'CLI',
      'Edge Runtime',
    ],
  },
  {
    title: 'Architecture',
    items: ['Accessibility', 'Fast Refresh', 'Next.js Compiler', 'Supported Browsers', 'Turbopack'],
  },
  { title: 'Community', items: ['Contribution Guide'] },
] as const;

function VersionSwitcher() {
  const [version, setVersion] = useState<string>(VERSIONS[0]);
  const mark = <IconWell name="stack-2" size="xs" tone="accent" />;
  return (
    <Menu.Root label="Version" align="start">
      <Menu.Trigger render={switcherRow({ mark, name: 'Documentation', hint: `v${version}` })} />
      <Menu.Group value={version} onValueChange={setVersion}>
        {VERSIONS.map((each) => (
          <Menu.Item key={each} value={each}>
            {`v${each}`}
          </Menu.Item>
        ))}
      </Menu.Group>
    </Menu.Root>
  );
}

export function DocsSidebar() {
  return (
    <Frame>
      <Sidebar.Root>
        <Sidebar.Aside>
          <Sidebar.Header>
            <VersionSwitcher />
          </Sidebar.Header>
          <Sidebar.Panel>
            {DOCS.map((section) => (
              <Sidebar.Group key={section.title} collapsible>
                <Sidebar.GroupLabel>{section.title}</Sidebar.GroupLabel>
                {section.items.map((item) => (
                  <Sidebar.Item key={item} current={item === 'Data Fetching'} onPress={noop}>
                    {item}
                  </Sidebar.Item>
                ))}
              </Sidebar.Group>
            ))}
          </Sidebar.Panel>
          <Sidebar.Handle />
        </Sidebar.Aside>
        <Page trail="Building Your Application / Data Fetching" />
      </Sidebar.Root>
    </Frame>
  );
}

type Tree = string | readonly [string, readonly Tree[]];

const TREE: readonly Tree[] = [
  ['app', [['api', [['hello', ['route.ts']]]], 'page.tsx', 'layout.tsx', ['blog', ['page.tsx']]]],
  ['components', [['ui', ['button.tsx', 'card.tsx']], 'header.tsx', 'footer.tsx']],
  ['lib', ['util.ts']],
  ['public', ['favicon.ico', 'vercel.svg']],
  '.eslintrc.json',
  '.gitignore',
  'next.config.js',
  'tailwind.config.js',
  'package.json',
  'README.md',
];

const CHANGES = [
  { file: 'README.md', state: 'M' },
  { file: 'api/hello/route.ts', state: 'U' },
  { file: 'app/layout.tsx', state: 'M' },
] as const;

function treeEntry(node: Tree): ReactElement {
  if (typeof node === 'string') {
    return (
      <Sidebar.Item key={node} icon="file" current={node === 'button.tsx'} onPress={noop}>
        {node}
      </Sidebar.Item>
    );
  }
  const [name, children] = node;
  return (
    <Sidebar.Submenu key={name} icon="folder" defaultExpanded={name === 'components'}>
      <Sidebar.Label>{name}</Sidebar.Label>
      {children.map((child) => treeEntry(child))}
    </Sidebar.Submenu>
  );
}

export function FileTree() {
  return (
    <Frame>
      <Sidebar.Root>
        <Sidebar.Aside>
          <Sidebar.Panel>
            <Sidebar.Group>
              <Sidebar.GroupLabel>Changes</Sidebar.GroupLabel>
              {CHANGES.map((change) => (
                <Sidebar.Item key={change.file} icon="file" onPress={noop}>
                  <Sidebar.Label>{change.file}</Sidebar.Label>
                  <Sidebar.Trailing>{change.state}</Sidebar.Trailing>
                </Sidebar.Item>
              ))}
            </Sidebar.Group>
            <Sidebar.Group>
              <Sidebar.GroupLabel>Files</Sidebar.GroupLabel>
              {TREE.map((node) => treeEntry(node))}
            </Sidebar.Group>
          </Sidebar.Panel>
        </Sidebar.Aside>
        <Page trail="components / ui / button.tsx" />
      </Sidebar.Root>
    </Frame>
  );
}

const APPLICATION = [
  { title: 'Calendar', icon: 'calendar' },
  { title: 'Search', icon: 'search' },
  { title: 'Settings', icon: 'settings' },
] as const;

function AddProject() {
  return (
    <IconButton icon="plus" label="Add Project" variant="ghost" diameter={28} onPress={noop} />
  );
}

function ApplicationGroup() {
  return (
    <Sidebar.Group>
      <Sidebar.GroupLabel>Application</Sidebar.GroupLabel>
      <Sidebar.Actions>
        <AddProject />
      </Sidebar.Actions>
      <Sidebar.Item icon="home" current onPress={noop}>
        <Sidebar.Label>Home</Sidebar.Label>
        <Sidebar.Actions>
          <AddProject />
        </Sidebar.Actions>
      </Sidebar.Item>
      <Sidebar.Item icon="inbox" onPress={noop}>
        <Sidebar.Label>Inbox</Sidebar.Label>
        <Sidebar.Trailing>24</Sidebar.Trailing>
      </Sidebar.Item>
      {APPLICATION.map((entry) => (
        <Sidebar.Item key={entry.title} icon={entry.icon} onPress={noop}>
          {entry.title}
        </Sidebar.Item>
      ))}
    </Sidebar.Group>
  );
}

export function BadgesAndActions() {
  return (
    <Frame>
      <Sidebar.Root>
        <Sidebar.Aside>
          <Sidebar.Panel>
            <ApplicationGroup />
            <NavProjects />
          </Sidebar.Panel>
        </Sidebar.Aside>
        <Page />
      </Sidebar.Root>
    </Frame>
  );
}

function WorkspaceSwitcher() {
  const [workspace, setWorkspace] = useState('Select Workspace');
  return (
    <Menu.Root label="Workspace" align="start">
      <Menu.Trigger
        render={(bind) => (
          <Sidebar.Item {...bind}>
            <Sidebar.Label>{workspace}</Sidebar.Label>
            <Sidebar.Trailing>
              <Icon name="chevron-down" size={16} color="textDim" />
            </Sidebar.Trailing>
          </Sidebar.Item>
        )}
      />
      <Menu.Item onSelect={() => setWorkspace('Acme Inc')}>Acme Inc</Menu.Item>
      <Menu.Item onSelect={() => setWorkspace('Acme Corp.')}>Acme Corp.</Menu.Item>
    </Menu.Root>
  );
}

export function WorkspaceSidebar() {
  return (
    <Frame>
      <Sidebar.Root>
        <Sidebar.Aside>
          <Sidebar.Header>
            <WorkspaceSwitcher />
          </Sidebar.Header>
          <Sidebar.Panel>
            <NavProjects />
          </Sidebar.Panel>
          <Sidebar.Footer>
            <NavUser />
          </Sidebar.Footer>
        </Sidebar.Aside>
        <Page />
      </Sidebar.Root>
    </Frame>
  );
}
