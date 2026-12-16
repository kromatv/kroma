// @vitest-environment jsdom

import { cleanup, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Chip } from '#ui/components/atoms/chip';
import { Text } from '#ui/components/atoms/text';
import { ListRow } from '#ui/components/molecules/list-row';
import { CONTROL } from '#ui/lib/field/field-shell';
import { MEMBER_INSET } from '#ui/lib/focus-ring/ring-scope';
import { declared, onScreen } from '#ui/testing';
import { Section } from './section.component';

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

const markup = (ui: ReactElement): string => {
  const { container } = render(ui);
  const html = container.querySelector('[data-kroma-theme]')?.innerHTML ?? container.innerHTML;
  cleanup();
  return html;
};

const hairlines = (root: HTMLElement): Element[] =>
  [...root.querySelectorAll('div')].filter((el) => getComputedStyle(el).height === '1px');

afterEach(cleanup);

describe('the header', () => {
  it('is lifted out of the content whatever order it was written in', () => {
    const written = markup(
      <Section.Root>
        <Text>First line</Text>
        <Section.Header>
          <Section.Title>Playback</Section.Title>
        </Section.Header>
      </Section.Root>,
    );
    const sorted = markup(
      <Section.Root>
        <Section.Header>
          <Section.Title>Playback</Section.Title>
        </Section.Header>
        <Text>First line</Text>
      </Section.Root>,
    );
    expect(written).toBe(sorted);
  });
});

describe('the rule', () => {
  it('comes with the header', () => {
    const { container } = render(
      <Section.Root>
        <Section.Header>
          <Section.Title>Playback</Section.Title>
        </Section.Header>
        <Text>First line</Text>
      </Section.Root>,
    );
    expect(hairlines(container)).toHaveLength(1);
  });

  it('is not drawn over a band that has no header', () => {
    const { container } = render(
      <Section.Root>
        <Text>First line</Text>
      </Section.Root>,
    );
    expect(hairlines(container)).toHaveLength(0);
    expect(screen.getByText('First line')).toBeTruthy();
  });
});

const band = (icon?: 'server') => (
  <Section.Root>
    <Section.Header>
      <Section.Title>Server</Section.Title>
    </Section.Header>
    <ListRow.Group size="md">
      <ListRow.Root icon={icon}>
        <ListRow.Label>Name</ListRow.Label>
      </ListRow.Root>
    </ListRow.Group>
    <Section.Footer>How the server shows on your devices</Section.Footer>
  </Section.Root>
);

const Rows = () => (
  <ListRow.Group>
    <ListRow.Root>
      <ListRow.Label>Name</ListRow.Label>
    </ListRow.Root>
  </ListRow.Group>
);

function titleLine(): HTMLElement {
  const line = screen.getByRole('heading', { name: 'Server' }).parentElement;
  if (line === null) {
    throw new Error('the title has no line');
  }
  return line;
}

describe('a band of rows', () => {
  it('draws no rule over the card, whose edge already sets it apart', () => {
    const { container } = render(band());

    expect(hairlines(container)).toHaveLength(0);
  });

  it('lines its title and its note up with the text of the rows', () => {
    render(band());
    const inset = `${1 + MEMBER_INSET + CONTROL.md.px}px`;

    const note = screen.getByText('How the server shows on your devices');

    expect(declared(titleLine(), 'paddingLeft')).toBe(inset);
    expect(declared(note, 'paddingLeft')).toBe(inset);
  });

  it('is not one when the group is drawn by a component of the caller', () => {
    const { container } = render(
      <Section.Root>
        <Section.Header>
          <Section.Title>Server</Section.Title>
        </Section.Header>
        <Rows />
      </Section.Root>,
    );

    expect(hairlines(container)).toHaveLength(1);
  });

  it('keeps its rule when the group shares the band with something else', () => {
    const { container } = render(
      <Section.Root>
        <Section.Header>
          <Section.Title>Server</Section.Title>
        </Section.Header>
        <ListRow.Group>
          <ListRow.Root>
            <ListRow.Label>Name</ListRow.Label>
          </ListRow.Root>
        </ListRow.Group>
        <Text>More</Text>
      </Section.Root>,
    );

    expect(hairlines(container)).toHaveLength(1);
  });

  it('lines its title up with the icons of rows that lead with one', () => {
    render(band('server'));

    expect(declared(titleLine(), 'paddingLeft')).toBe(`${1 + MEMBER_INSET + CONTROL.md.py}px`);
  });
});

describe('Section.Actions', () => {
  it('sits at the far end of the title line, the title taking what the line leaves', () => {
    render(
      <Section.Root>
        <Section.Header>
          <Section.Title>Playback</Section.Title>
          <Section.Actions>
            <Chip variant="subtle" label="See all" />
          </Section.Actions>
        </Section.Header>
        <Text>First line</Text>
      </Section.Root>,
    );

    const title = screen.getByText('Playback');
    const actions = title.parentElement?.lastElementChild ?? document.body;

    expect(actions.contains(screen.getByText('See all'))).toBe(true);
    expect(getComputedStyle(title).flexGrow).toBe('1');
    expect(getComputedStyle(actions).marginLeft).not.toBe('auto');
  });
});

describe('Section.Title', () => {
  it('is the band heading, under whatever titles the screen it sits on', () => {
    render(
      <Section.Root>
        <Section.Header>
          <Section.Title>Playback</Section.Title>
        </Section.Header>
        <Text>First line</Text>
      </Section.Root>,
    );

    const heading = screen.getByRole('heading', { name: 'Playback' });

    expect(heading.tagName).toBe('H2');
    expect(heading.getAttribute('aria-level')).toBe('2');
  });
});

describe('Section.Footer', () => {
  it('sits under the content whatever order it was written in', () => {
    render(
      <Section.Root>
        <Section.Footer>What the group is for</Section.Footer>
        <Text>First line</Text>
        <Text>Second line</Text>
      </Section.Root>,
    );

    const lines = [...document.querySelectorAll('[dir="auto"]')].map((node) => node.textContent);

    expect(lines).toEqual(['First line', 'Second line', 'What the group is for']);
  });

  it('is not a heading, so the band keeps one name', () => {
    render(
      <Section.Root>
        <Section.Header>
          <Section.Title>Playback</Section.Title>
        </Section.Header>
        <Text>First line</Text>
        <Section.Footer>What the group is for</Section.Footer>
      </Section.Root>,
    );

    expect(screen.getAllByRole('heading').map((node) => node.textContent)).toEqual(['Playback']);
  });
});
