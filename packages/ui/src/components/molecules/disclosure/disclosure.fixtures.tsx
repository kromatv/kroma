import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { Card } from '#ui/components/molecules/card';
import { Field } from '#ui/components/molecules/field';
import { ListRow } from '#ui/components/molecules/list-row';

import { Disclosure } from './disclosure.component';

export function Parts() {
  return (
    <Disclosure.Root defaultOpen>
      <Disclosure.Trigger>Advanced</Disclosure.Trigger>
      <Disclosure.Panel>
        <Field.Root label="Custom endpoint">
          <Field.Input placeholder="https://" physicalKeyboard />
          <Field.Hint>Leave empty for the default.</Field.Hint>
        </Field.Root>
      </Disclosure.Panel>
    </Disclosure.Root>
  );
}

export function Controlled() {
  const [open, setOpen] = useState(false);
  return (
    <Box gap={8}>
      <Disclosure.Root open={open} onOpenChange={setOpen}>
        <Disclosure.Trigger>Toggle</Disclosure.Trigger>
        <Text>Content</Text>
      </Disclosure.Root>
      <Text variant="meta" color="textDim">
        {open ? 'Open' : 'Closed'}
      </Text>
    </Box>
  );
}

export function RadiusFields({ prefix }: Readonly<{ prefix: string }>) {
  return (
    <Box row gap={8}>
      <Box flex>
        <Field.Root label={`${prefix} X`} hideLabel>
          <Field.Input placeholder="0" defaultValue="0" physicalKeyboard />
        </Field.Root>
      </Box>
      <Box flex>
        <Field.Root label={`${prefix} Y`} hideLabel>
          <Field.Input placeholder="0" defaultValue="0" physicalKeyboard />
        </Field.Root>
      </Box>
    </Box>
  );
}

interface FileTreeItem {
  name: string;
  items?: readonly FileTreeItem[];
}

const FILE_TREE: readonly FileTreeItem[] = [
  {
    name: 'components',
    items: [
      {
        name: 'ui',
        items: [
          { name: 'button.tsx' },
          { name: 'card.tsx' },
          { name: 'dialog.tsx' },
          { name: 'input.tsx' },
          { name: 'select.tsx' },
          { name: 'table.tsx' },
        ],
      },
      { name: 'login-form.tsx' },
      { name: 'register-form.tsx' },
    ],
  },
  { name: 'lib', items: [{ name: 'utils.ts' }, { name: 'cn.ts' }, { name: 'api.ts' }] },
  {
    name: 'hooks',
    items: [
      { name: 'use-media-query.ts' },
      { name: 'use-debounce.ts' },
      { name: 'use-local-storage.ts' },
    ],
  },
  { name: 'types', items: [{ name: 'index.d.ts' }, { name: 'api.d.ts' }] },
  {
    name: 'public',
    items: [{ name: 'favicon.ico' }, { name: 'logo.svg' }, { name: 'images' }],
  },
  { name: 'app.tsx' },
  { name: 'layout.tsx' },
  { name: 'globals.css' },
  { name: 'package.json' },
  { name: 'tsconfig.json' },
  { name: 'README.md' },
  { name: '.gitignore' },
];

function Entry({ item }: Readonly<{ item: FileTreeItem }>) {
  if (!item.items) {
    return (
      <ListRow.Root icon="file" size="sm">
        <ListRow.Label>{item.name}</ListRow.Label>
      </ListRow.Root>
    );
  }
  return (
    <Disclosure.Root>
      <Disclosure.Trigger>{item.name}</Disclosure.Trigger>
      <Box ps={16}>
        {item.items.map((child) => (
          <Entry key={child.name} item={child} />
        ))}
      </Box>
    </Disclosure.Root>
  );
}

export function FileTree() {
  return (
    <Card.Root size="sm">
      <Card.Body>
        {FILE_TREE.map((item) => (
          <Entry key={item.name} item={item} />
        ))}
      </Card.Body>
    </Card.Root>
  );
}
