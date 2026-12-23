import { sv, Text } from '@kromatv/ui/kit';
import { onScreen, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Page } from './page/page';
import { memoryRouter, type WorkbenchLocation } from './router/router';
import { type Story, story } from './story/story';
import { Workbench, type WorkbenchProps } from './workbench.component';

const DESK = 1440;

const tones = sv({ base: {}, variants: { tone: { neutral: {}, danger: {} } } });

const BUTTON = story({
  name: 'Button',
  group: 'Actions',
  variants: tones,
  args: { label: 'Press me', tone: 'neutral' },
  render: ({ label, tone }) => <Text>{`${label} in ${tone}`}</Text>,
});

const CARD: Story = {
  ...story({
    name: 'Card',
    group: 'Layout',
    args: { heading: 'A card' },
    render: ({ heading }) => <Text>{heading}</Text>,
  }),
  docs: () => <Text>How to use a card.</Text>,
};

const GUIDE: Page = {
  id: 'installing',
  title: 'Installing the kit',
  group: 'Guides',
  path: 'guides/01-installing.page.mdx',
  content: () => <Text>Add it to your app.</Text>,
};

const TOKENS: Page = {
  id: 'tokens',
  title: 'Reading the tokens',
  group: 'Guides',
  path: 'guides/02-tokens.page.mdx',
  content: () => <Text>A token is a name.</Text>,
};

function show(at: WorkbenchLocation, props: Partial<WorkbenchProps> = {}): void {
  render(
    onScreen(
      <Workbench
        stories={[BUTTON, CARD]}
        pages={[GUIDE, TOKENS]}
        router={memoryRouter(at)}
        {...props}
      />,
    ),
  );
}

function press(name: string): void {
  fireEvent.click(screen.getByRole('button', { name }));
}

const shown = (name: string) => screen.queryByRole('button', { name }) !== null;

function shut(): void {
  cleanup();
  windowWidth(0);
  localStorage.clear();
}

export { DESK, press, show, shown, shut };
