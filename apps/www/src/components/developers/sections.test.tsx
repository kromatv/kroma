// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { appWords } from '#site/lib/developers/example';
import { m } from '#site/paraglide/messages';
import { Commands } from './commands.component';
import { Declared } from './declared.component';
import { Files } from './files.component';
import { Publish } from './publish.component';
import { Recipes } from './recipes.component';
import { Tests } from './tests.component';

const tabs = () => screen.getAllByRole('tab');
const online = () => screen.getByText(appWords('internet')).closest('li');
const database = () => screen.getByText(appWords('database')).closest('li');

afterEach(cleanup);

describe('Files', () => {
  it('opens each file of the example whole', () => {
    const { container } = render(<Files />);

    for (const tab of tabs()) {
      fireEvent.click(tab);
      expect(container.querySelector('.code-window-bar')?.textContent).toContain(tab.textContent);
    }
  });
});

describe('Recipes', () => {
  it('has code and a guide for every answer', () => {
    const { container } = render(<Recipes />);
    const names = tabs()
      .map(({ textContent }) => textContent ?? '')
      .filter((name) => !name.includes('.'));

    for (const name of names) {
      fireEvent.click(screen.getByRole('tab', { name }));
      expect(container.querySelector('pre')?.textContent).not.toBe('');
      expect(screen.getByRole('link', { name: m.dev_guide() }).getAttribute('href')).toMatch(
        /docs\/modules\/[\w-]+\.md$/,
      );
    }
  });

  it('opens the other file of an answer', () => {
    const { container } = render(<Recipes />);

    fireEvent.click(screen.getByRole('tab', { name: 'server/src/kept.rs' }));

    expect(container.querySelector('pre')?.textContent).toContain('pub async fn list');
  });
});

describe('Declared', () => {
  it('fails the test and tells the installer less once the permission is gone', () => {
    const { container } = render(<Declared />);
    expect(online()?.getAttribute('aria-hidden')).toBe('false');
    expect(container.textContent).toContain('1 passed');

    fireEvent.click(screen.getByRole('switch'));

    expect(online()?.getAttribute('aria-hidden')).toBe('true');
    expect(database()?.getAttribute('aria-hidden')).toBe('false');
    expect(container.textContent).toContain('FAILED');
  });
});

describe('Tests', () => {
  it('shows what each kind of test prints', () => {
    const { container } = render(<Tests />);
    const seen = tabs().map((tab) => {
      fireEvent.click(tab);
      return container.textContent;
    });

    expect(new Set(seen).size).toBe(tabs().length);
  });
});

describe('Publish', () => {
  it('installs the module from the catalog, and takes it out again', () => {
    render(<Publish />);

    fireEvent.click(screen.getByRole('button', { name: appWords('install') }));
    fireEvent.click(screen.getByRole('button', { name: appWords('installed') }));

    expect(screen.getByRole('button', { name: appWords('install') })).toBeDefined();
  });
});

describe('Commands', () => {
  it('names each command once', () => {
    const { container } = render(<Commands />);
    const names = [...container.querySelectorAll('dt')].map(({ textContent }) => textContent);

    expect(names).toContain('kroma publish');
    expect(new Set(names).size).toBe(names.length);
  });
});
