// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { Message } from '#ui/components/molecules/message';
import { declared, onScreen, wearsRing } from '#ui/testing';
import { Bubble } from './bubble.component';

afterEach(cleanup);

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function sideOf(text: string): string | null {
  const surface = screen.getByText(text).parentElement?.parentElement;
  return surface ? declared(surface, 'alignSelf') : null;
}

describe('a bubble', () => {
  it('says its words and is no focus stop', () => {
    render(onScreen(<Bubble.Root variant="muted">How can I help you today?</Bubble.Root>));

    expect(screen.getByText('How can I help you today?')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('sits at the start of the conversation unless told otherwise', () => {
    render(onScreen(<Bubble.Root>Hey there!</Bubble.Root>));

    expect(sideOf('Hey there!')).toBe('flex-start');
  });

  it('takes the side of the message it is written in', () => {
    render(
      onScreen(
        <Message.Root align="end">
          <Bubble.Root>Deploying to prod real quick.</Bubble.Root>
        </Message.Root>,
      ),
    );

    expect(sideOf('Deploying to prod real quick.')).toBe('flex-end');
  });

  it('runs the whole row as the stretch of a ghost reply', () => {
    render(
      onScreen(<Bubble.Root variant="ghost">Ghost bubbles work for assistant text.</Bubble.Root>),
    );

    expect(sideOf('Ghost bubbles work for assistant text.')).toBe('stretch');
  });
});

describe('a bubble that does something', () => {
  it('is a button named by its words, run on a press', () => {
    const onPress = vi.fn();
    render(onScreen(<Bubble.Root onPress={onPress}>I forgot my password</Bubble.Root>));

    fireEvent.click(screen.getByRole('button', { name: 'I forgot my password' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is a link where it goes outside the app', () => {
    render(onScreen(<Bubble.Root href="https://ui.shadcn.com">Click here</Bubble.Root>));

    expect(screen.getByRole('link', { name: 'Click here' }).getAttribute('href')).toBe(
      'https://ui.shadcn.com',
    );
  });

  it('is one D-pad stop that runs on OK', () => {
    const onPress = vi.fn();
    render(
      onScreen(
        <>
          <Bubble.Root variant="tinted" onPress={onPress}>
            I need help with my subscription
          </Bubble.Root>
          <Focusable label="Below" />
        </>,
        { remote: true },
      ),
    );
    press('ArrowDown');

    press('Enter');

    expect(
      wearsRing(screen.getByRole('button', { name: 'I need help with my subscription' })),
    ).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('the reactions', () => {
  it('are announced once, by the name they are given', () => {
    render(
      onScreen(
        <Bubble.Root variant="muted">
          Yes. You are reading a demo that is demoing itself.
          <Bubble.Reactions label="Reactions: thumbs up, fire, eyes, and 2 more">
            <Icon name="thumb-up" size={16} />
            +2
          </Bubble.Reactions>
        </Bubble.Root>,
      ),
    );

    expect(
      screen.getByRole('img', { name: 'Reactions: thumbs up, fire, eyes, and 2 more' }),
    ).toBeDefined();
  });

  it('go above the bubble on the top side, wherever they are written', () => {
    render(
      onScreen(
        <Bubble.Root align="end">
          Tests passed on the first try.
          <Bubble.Reactions side="top" align="start">
            +2
          </Bubble.Reactions>
        </Bubble.Root>,
      ),
    );
    const words = screen.getByText('Tests passed on the first try.');
    const reactions = screen.getByText('+2');

    expect(
      reactions.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('hold controls that are focus stops of their own', () => {
    const onRun = vi.fn();
    render(
      onScreen(
        <Bubble.Root variant="danger">
          Are you sure I can run this command?
          <Bubble.Reactions>
            <Focusable label="Yes, run it" onPress={onRun} />
          </Bubble.Reactions>
        </Bubble.Root>,
        { remote: true },
      ),
    );
    press('ArrowDown');

    press('Enter');

    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it('say so when they are written outside a bubble', () => {
    expect(() => render(<Bubble.Reactions>+2</Bubble.Reactions>)).toThrow(
      '<Bubble.Reactions> must be used inside <Bubble.Root>',
    );
  });
});

describe('a group', () => {
  it('keeps each bubble on its own side', () => {
    render(
      onScreen(
        <Bubble.Group>
          <Bubble.Root align="end">You tell me!</Bubble.Root>
          <Bubble.Root variant="muted">Can you tell me what's the issue?</Bubble.Root>
        </Bubble.Group>,
      ),
    );

    expect(sideOf('You tell me!')).toBe('flex-end');
    expect(sideOf("Can you tell me what's the issue?")).toBe('flex-start');
  });
});
