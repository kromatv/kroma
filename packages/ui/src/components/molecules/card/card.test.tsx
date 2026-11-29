// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AspectRatio } from '#ui/components/atoms/aspect-ratio';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { declared } from '#ui/testing';
import { Card } from './card.component';

afterEach(cleanup);

function insetOf(el: HTMLElement): string | null {
  for (let at: HTMLElement | null = el; at; at = at.parentElement) {
    const inset = declared(at, 'paddingLeft');
    if (inset && inset !== '0px') {
      return inset;
    }
  }
  return null;
}

const before = (first: string, second: string): boolean =>
  Boolean(
    screen.getByText(first).compareDocumentPosition(screen.getByText(second)) &
    Node.DOCUMENT_POSITION_FOLLOWING,
  );

describe('the bands', () => {
  it('are inset from the edge by the size the card is', () => {
    render(
      <Card.Root size="sm">
        <Card.Header>
          <Card.Title>Scheduled reports</Card.Title>
        </Card.Header>
        <Card.Body>Weekly snapshots.</Card.Body>
        <Card.Footer>
          <Text>See what's new</Text>
        </Card.Footer>
      </Card.Root>,
    );

    expect(insetOf(screen.getByText('Scheduled reports'))).toBe('16px');
    expect(insetOf(screen.getByText('Weekly snapshots.'))).toBe('16px');
    expect(insetOf(screen.getByText("See what's new"))).toBe('16px');
  });

  it('take the spacing a caller names over the size', () => {
    render(
      <Card.Root spacing={32}>
        <Card.Body>Terms of Service</Card.Body>
      </Card.Root>,
    );

    expect(insetOf(screen.getByText('Terms of Service'))).toBe('32px');
  });

  it('leave anything that is no band running to the edges', () => {
    render(
      <Card.Root>
        <Text>Edge to edge</Text>
      </Card.Root>,
    );

    expect(insetOf(screen.getByText('Edge to edge'))).toBeNull();
  });
});

describe('the media', () => {
  it('goes to the top whatever order it was written in', () => {
    render(
      <Card.Root>
        <Card.Header>
          <Card.Title>Design systems meetup</Card.Title>
        </Card.Header>
        <Card.Media>
          <Text>Event cover</Text>
        </Card.Media>
      </Card.Root>,
    );

    expect(before('Event cover', 'Design systems meetup')).toBe(true);
  });
});

describe('the header', () => {
  it('pins its actions after the title, even written first', () => {
    render(
      <Card.Root>
        <Card.Header>
          <Card.Actions>
            <Text>Sign Up</Text>
          </Card.Actions>
          <Card.Title>Login to your account</Card.Title>
          <Card.Subtitle>Enter your email below</Card.Subtitle>
        </Card.Header>
      </Card.Root>,
    );

    expect(before('Enter your email below', 'Sign Up')).toBe(true);
  });

  it('names the card to assistive tech by its title', () => {
    render(
      <Card.Root>
        <Card.Header>
          <Card.Title>Login to your account</Card.Title>
        </Card.Header>
      </Card.Root>,
    );

    expect(screen.getByRole('heading', { name: 'Login to your account' })).toBeTruthy();
  });
});

describe('what the card holds', () => {
  it('takes the card corner less the spacing when it states none of its own', () => {
    render(
      <Card.Root spacing={6}>
        <Card.Body>
          <AspectRatio ratio={1}>
            <Box accessibilityLabel="art" />
          </AspectRatio>
        </Card.Body>
      </Card.Root>,
    );

    const frame = screen.getByLabelText('art').parentElement;

    expect(frame && declared(frame, 'borderTopLeftRadius')).toBe('calc(var(--radius-xl) - 6px)');
  });
});

describe('a part outside its Root', () => {
  it('says so rather than rendering nothing', () => {
    expect(() => render(<Card.Body>orphan</Card.Body>)).toThrow(
      '<Card.Body> must be used inside <Card.Root>',
    );
  });
});
