// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { appWords, exampleWords } from '#site/lib/developers/example';
import { m } from '#site/paraglide/messages';
import { Abilities } from './abilities.component';
import { Build, SmallModules } from './build.component';
import { Commands } from './commands.component';
import { Declared } from './declared.component';
import { Help, Questions } from './help.component';
import { Inside } from './inside.component';
import { Publish } from './publish.component';
import { Tests } from './tests.component';

const outside = (part: HTMLElement) => part.querySelectorAll('.dev-walk-notes a');
const online = () => screen.getByText(appWords('internet')).closest('li');
const database = () => screen.getByText(appWords('database')).closest('li');

afterEach(cleanup);

describe.each([
  ['Build', Build],
  ['SmallModules', SmallModules],
])('%s', (_, Walks) => {
  it('explains every piece with code and a way to read more', () => {
    const { container } = render(<Walks />);
    const [pieces] = screen.getAllByRole('tablist');

    for (const piece of within(pieces ?? container).getAllByRole('tab')) {
      fireEvent.click(piece);
      expect(container.querySelector('pre .dev-line-lit')).not.toBeNull();
      expect(outside(container).length).toBeGreaterThan(0);
    }
  });
});

describe('Inside', () => {
  it('follows one press with the words of the example', () => {
    const { container } = render(<Inside />);

    expect(container.textContent).toContain(exampleWords('actions.keep'));
    expect(container.textContent).toContain(exampleWords('actions.kept', { title: 'Sintel' }));
  });
});

describe('Abilities', () => {
  it('leads each one to its guide', () => {
    const { container } = render(<Abilities />);
    const links = [...container.querySelectorAll('a')].map(({ href }) => href);

    expect(links).toHaveLength(12);
    expect(links.filter((href) => !/docs\/modules\/[\w-]+\.md$/.test(href))).toEqual([]);
  });
});

describe('Help', () => {
  it('has an answer for every message', () => {
    const { container } = render(<Help />);

    expect(container.querySelectorAll('dt')).toHaveLength(7);
    expect([...container.querySelectorAll('dd')].every(({ textContent }) => textContent)).toBe(
      true,
    );
  });
});

describe('Questions', () => {
  it('sends a question it does not answer to the issues', () => {
    const { container } = render(<Questions />);

    expect(container.querySelector('a')?.getAttribute('href')).toMatch(/\/issues$/);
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
    const kinds = within(screen.getByRole('tablist', { name: m.dev_test_title() }));
    const seen = kinds.getAllByRole('tab').map((tab) => {
      fireEvent.click(tab);
      return container.textContent;
    });

    expect(new Set(seen).size).toBe(4);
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
