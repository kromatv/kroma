// @vitest-environment jsdom

import { cleanup, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Box } from '#ui/components/atoms/box';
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
  <ListRow.Group size="md">
    <ListRow.Root>
      <ListRow.Label>Name</ListRow.Label>
    </ListRow.Root>
  </ListRow.Group>
);

const titled = (content: ReactElement) => (
  <Section.Root>
    <Section.Header>
      <Section.Title>Server</Section.Title>
    </Section.Header>
    {content}
  </Section.Root>
);

function titleLine(): HTMLElement {
  const line = screen.getByRole('heading', { name: 'Server' }).parentElement?.parentElement;
  if (!line) {
    throw new Error('the title has no line');
  }
  return line;
}

describe('a band of rows', () => {
  it('lines its title and its note up with the text of the rows', () => {
    render(band());
    const inset = `${1 + MEMBER_INSET + CONTROL.md.px}px`;

    const note = screen.getByText('How the server shows on your devices');

    expect(declared(titleLine(), 'paddingLeft')).toBe(inset);
    expect(declared(note, 'paddingLeft')).toBe(inset);
  });

  it('lines its title up with a list that shares the band with something else', () => {
    render(
      titled(
        <>
          <Rows />
          <Text>More</Text>
        </>,
      ),
    );

    expect(declared(titleLine(), 'paddingLeft')).toBe(`${1 + MEMBER_INSET + CONTROL.md.px}px`);
  });

  it('puts its title back at the edge once the list is gone', () => {
    const { rerender } = render(titled(<Rows />));

    rerender(onScreen(titled(<Text>Nothing yet</Text>)));

    expect(Number.parseFloat(declared(titleLine(), 'paddingLeft') ?? '0')).toBe(0);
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

    const title = screen.getByText('Playback').parentElement ?? document.body;
    const actions = title.nextElementSibling ?? document.body;

    expect(actions.contains(screen.getByText('See all'))).toBe(true);
    expect(declared(title, 'flexGrow')).toBe('1');
    expect(declared(title, 'minWidth')).toBe('120px');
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

  it('keeps its own height over a text it is stacked with, outside a header', () => {
    render(
      <Box gap={8}>
        <Section.Title>Biography</Section.Title>
        <Text>Born in London</Text>
      </Box>,
    );

    const heading = screen.getByRole('heading', { name: 'Biography' });

    expect(heading.parentElement?.contains(screen.getByText('Born in London'))).toBe(true);
    expect(declared(heading, 'flexBasis')).not.toBe('0px');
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
