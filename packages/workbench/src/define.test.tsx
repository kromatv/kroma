// @vitest-environment jsdom

import { Text } from '@kromatv/ui/kit';
import { onScreen, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Linking } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineWorkbench, type WorkbenchDefinition } from './define';
import { memoryRouter } from './router/router';
import { story } from './story/story';

const REPOSITORY = 'https://github.com/kromatv/kroma';
const COMMIT = 'c51eb485a1b2c3d4e5f60718293a4b5c6d7e8f90';
const SOURCE = 'Read this component’s source on GitHub';

const drawn = (name: string) => ({
  ...story({ name, group: 'Actions', render: () => <Text>{`a ${name}`}</Text> }),
  path: `packages/ui/src/${name}/${name}.story.mdx`,
});

const STORIES = [drawn('button'), drawn('chip')];

function show(definition: Partial<WorkbenchDefinition> = {}): void {
  windowWidth(1440);
  const Configured = defineWorkbench({
    stories: STORIES,
    router: memoryRouter({ story: 'button' }),
    ...definition,
  });
  render(onScreen(<Configured />));
}

function press(...names: string[]): void {
  for (const name of names) {
    fireEvent.click(screen.getByRole('button', { name }));
  }
}

afterEach(() => {
  cleanup();
  windowWidth(0);
  history.replaceState(null, '', '/');
});

describe('defineWorkbench', () => {
  it('opens the stories it was given', () => {
    show();

    expect(screen.getByText('a button')).toBeTruthy();
    expect(screen.queryByRole('button', { name: SOURCE })).toBeNull();
  });

  it('keeps the address in the browser unless told otherwise', () => {
    show({ router: undefined });

    press('chip');

    expect(location.pathname).toBe('/story/chip');
  });

  it('puts the provider’s value behind a lens, before the host’s own', () => {
    show({
      provider: {
        name: 'Language',
        values: [
          { value: 'en', label: 'English' },
          { value: 'fr', label: 'Français' },
        ],
        render: (value, _set, children) => (
          <>
            <Text>{`speaking ${value}`}</Text>
            {children}
          </>
        ),
      },
      lenses: [
        {
          id: 'density',
          name: 'Density',
          choices: [{ value: 'cosy', label: 'Cosy' }],
          value: 'cosy',
          onChange: vi.fn(),
        },
      ],
    });
    expect(screen.getByText('speaking en')).toBeTruthy();

    press('Language: English', 'Français');

    expect(screen.getByText('speaking fr')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Language: Français' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Density: Cosy' })).toBeTruthy();
  });

  it('starts the provider on the value it names', () => {
    show({
      provider: {
        name: 'Language',
        initial: 'fr',
        values: [
          { value: 'en', label: 'English' },
          { value: 'fr', label: 'Français' },
        ],
        render: (_value, _set, children) => children,
      },
    });

    expect(screen.getByRole('button', { name: 'Language: Français' })).toBeTruthy();
  });

  it('links the source of the story on the canvas, whichever one that is', () => {
    const openURL = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    show({
      source: {
        repository: REPOSITORY,
        commit: COMMIT,
        dirty: false,
        root: 'packages/ui/src',
      },
    });
    const folder = `${REPOSITORY}/tree/${COMMIT}/packages/ui/src`;

    press(SOURCE);
    press('chip', SOURCE);

    expect(openURL.mock.calls).toEqual([[`${folder}/button`], [`${folder}/chip`]]);
  });
});
