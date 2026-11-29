// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onScreen, wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Accordion, type AccordionRootProps } from './accordion.component';

const { clearPressGuard, render: renderRaw } = createInputTestHost();

const render = (ui: ReactElement, options?: { remote: boolean }) =>
  renderRaw(onScreen(ui, options));

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function Faq(props: Readonly<AccordionRootProps>) {
  return (
    <Accordion.Root {...props}>
      <Accordion.Item value="shipping">
        <Accordion.Trigger>What are your shipping options?</Accordion.Trigger>
        <Accordion.Panel>We offer standard, express, and overnight shipping.</Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item value="returns">
        <Accordion.Trigger>What is your return policy?</Accordion.Trigger>
        <Accordion.Panel>Returns accepted within 30 days.</Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item value="support" disabled>
        <Accordion.Trigger>How can I contact customer support?</Accordion.Trigger>
        <Accordion.Panel>Reach us via email, live chat, or phone.</Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>
  );
}

const trigger = (name: string) => screen.getByRole('button', { name });
const shown = (text: string) => screen.queryByText(text) !== null;

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('one item open at a time', () => {
  it('opens the item pressed and closes the one that was open', () => {
    render(<Faq defaultValue="shipping" />);

    fireEvent.click(trigger('What is your return policy?'));

    expect(shown('Returns accepted within 30 days.')).toBe(true);
    expect(shown('We offer standard, express, and overnight shipping.')).toBe(false);
  });

  it('closes the open item on a second press', () => {
    render(<Faq defaultValue="shipping" />);

    fireEvent.click(trigger('What are your shipping options?'));

    expect(trigger('What are your shipping options?').getAttribute('aria-expanded')).toBe('false');
  });

  it('reports the open item as one value', () => {
    const onValueChange = vi.fn();
    render(<Faq onValueChange={onValueChange} />);

    fireEvent.click(trigger('What is your return policy?'));

    expect(onValueChange.mock.lastCall?.[0]).toBe('returns');
  });

  it('shows what a controlled caller holds', () => {
    render(<Faq value="returns" />);

    expect(trigger('What is your return policy?').getAttribute('aria-expanded')).toBe('true');
  });
});

describe('several items open', () => {
  it('leaves the others open under multiple', () => {
    render(<Faq multiple defaultValue={['shipping']} />);

    fireEvent.click(trigger('What is your return policy?'));

    expect(shown('Returns accepted within 30 days.')).toBe(true);
    expect(shown('We offer standard, express, and overnight shipping.')).toBe(true);
  });

  it('reports every open item', () => {
    const onValueChange = vi.fn();
    render(<Faq multiple defaultValue={['shipping']} onValueChange={onValueChange} />);

    fireEvent.click(trigger('What is your return policy?'));

    expect(onValueChange.mock.lastCall?.[0]).toEqual(['shipping', 'returns']);
  });
});

describe('a disabled item', () => {
  it('cannot be opened', () => {
    render(<Faq />);

    fireEvent.click(trigger('How can I contact customer support?'));

    expect(shown('Reach us via email, live chat, or phone.')).toBe(false);
  });
});

describe('the rules', () => {
  it('fall between the items, never above the first', () => {
    const { container } = render(<Faq />);

    const hairlines = [...container.querySelectorAll('div')].filter(
      (el) => getComputedStyle(el).height === '1px',
    );

    expect(hairlines).toHaveLength(2);
  });
});

describe('under a D-pad', () => {
  it('walks down from one trigger to the next', () => {
    render(<Faq />, { remote: true });
    press('ArrowDown');

    press('ArrowDown');

    expect(wearsRing(trigger('What is your return policy?'))).toBe(true);
  });

  it('opens the item on Enter', () => {
    render(<Faq />, { remote: true });
    press('ArrowDown');

    press('Enter');

    expect(shown('We offer standard, express, and overnight shipping.')).toBe(true);
  });
});

describe('a part outside its item', () => {
  it('says so rather than rendering nothing', () => {
    expect(() =>
      render(
        <Accordion.Root>
          <Accordion.Trigger>Orphan</Accordion.Trigger>
        </Accordion.Root>,
      ),
    ).toThrow('<Accordion.Trigger> must be used inside <Accordion.Item>');
  });
});
