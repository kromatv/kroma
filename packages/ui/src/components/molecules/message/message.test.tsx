// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { declared } from '#ui/testing';
import { Message } from './message.component';

afterEach(cleanup);

const before = (first: string, second: string): boolean =>
  Boolean(
    screen.getByText(first).compareDocumentPosition(screen.getByText(second)) &
    Node.DOCUMENT_POSITION_FOLLOWING,
  );

function bandOf(text: string): HTMLElement {
  const band = screen.getByText(text).parentElement;
  if (!band) {
    throw new Error(`${text} sits in no band`);
  }
  return band;
}

describe('a message', () => {
  it('puts the avatar before what it says on the start side', () => {
    render(
      <Message.Root>
        <Text>It's 4:55 PM. On a Friday.</Text>
        <Message.Media>
          <Text>R</Text>
        </Message.Media>
      </Message.Root>,
    );

    expect(before('R', "It's 4:55 PM. On a Friday.")).toBe(true);
  });

  it('puts the avatar after what it says on the end side', () => {
    render(
      <Message.Root align="end">
        <Message.Media>
          <Text>ME</Text>
        </Message.Media>
        <Text>Deploying to prod real quick.</Text>
      </Message.Root>,
    );

    expect(before('Deploying to prod real quick.', 'ME')).toBe(true);
  });

  it('sets the header above and the footer under, wherever they are written', () => {
    render(
      <Message.Root>
        <Message.Footer>Delivered</Message.Footer>
        <Text>I already checked the logs.</Text>
        <Message.Header>Olivia</Message.Header>
      </Message.Root>,
    );

    expect(before('Olivia', 'I already checked the logs.')).toBe(true);
    expect(before('I already checked the logs.', 'Delivered')).toBe(true);
  });
});

describe('the footer', () => {
  it('follows the side of the message', () => {
    render(
      <Message.Root align="end">
        <Text>It's a one-line change.</Text>
        <Message.Footer>Delivered</Message.Footer>
      </Message.Root>,
    );

    expect(declared(bandOf('Delivered'), 'alignSelf')).toBe('flex-end');
  });

  it('stays clear of the avatar column', () => {
    render(
      <Message.Root>
        <Message.Media />
        <Text>The install failure is coming from the workspace package.</Text>
        <Message.Footer>Read</Message.Footer>
      </Message.Root>,
    );

    expect(declared(bandOf('Read'), 'paddingLeft')).toBe('40px');
  });

  it('runs to the edge where the message has no avatar', () => {
    render(
      <Message.Root>
        <Text>Okay drop me a link.</Text>
        <Message.Footer>Failed to send</Message.Footer>
      </Message.Root>,
    );

    expect(declared(bandOf('Failed to send'), 'paddingLeft')).toBe('0px');
  });

  it('draws what it is handed as it was written', () => {
    render(
      <Message.Root>
        <Text>The install failure is coming from the workspace package.</Text>
        <Message.Footer>
          <Text>Copy</Text>
        </Message.Footer>
      </Message.Root>,
    );

    expect(screen.getByText('Copy')).toBeDefined();
  });
});

describe('a group', () => {
  it('holds the messages of one sender in the order they were written', () => {
    render(
      <Message.Group>
        <Message.Root>
          <Text>I checked the registry addresses.</Text>
        </Message.Root>
        <Message.Root>
          <Text>The component and example JSON now live under the UI registry.</Text>
        </Message.Root>
      </Message.Group>,
    );

    expect(
      before(
        'I checked the registry addresses.',
        'The component and example JSON now live under the UI registry.',
      ),
    ).toBe(true);
  });
});

describe('a part outside its Root', () => {
  it('says so rather than rendering nothing', () => {
    expect(() => render(<Message.Footer>Delivered</Message.Footer>)).toThrow(
      '<Message.Footer> must be used inside <Message.Root>',
    );
  });
});
