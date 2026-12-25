// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OtpField, REGEXP_ONLY_CHARS } from './otp-field.component';

const row = (container: HTMLElement) => container.firstElementChild as HTMLElement;
const entry = (container: HTMLElement) => container.querySelector('input');

function type(container: HTMLElement, text: string) {
  const input = entry(container);
  if (!input) {
    throw new Error('no entry mounted');
  }
  fireEvent.change(input, { target: { value: text } });
}

function twoGroups(each: number) {
  const run = (side: string) => (
    <OtpField.Group key={side}>
      {Array.from({ length: each }, (_, at) => `${side}-${at}`).map((key) => (
        <OtpField.Slot key={key} />
      ))}
    </OtpField.Group>
  );
  return [run('first'), <OtpField.Separator key="seam" />, run('second')];
}

const carets = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('div')).filter(
    (node) => getComputedStyle(node).width === '2px',
  );

describe('OtpField', () => {
  it('is a namespace of parts, not a component', () => {
    expect(typeof OtpField).toBe('object');
    expect(Object.keys(OtpField).sort((a, b) => a.localeCompare(b))).toEqual([
      'Group',
      'Root',
      'Separator',
      'Slot',
    ]);
  });

  it('gives a slot its place in the code from where it sits, across groups', () => {
    const { container } = render(
      <OtpField.Root maxLength={4} defaultValue="ABC">
        <OtpField.Group>
          <OtpField.Slot />
          <OtpField.Slot />
        </OtpField.Group>
        <OtpField.Separator />
        <OtpField.Group>
          <OtpField.Slot />
          <OtpField.Slot />
        </OtpField.Group>
      </OtpField.Root>,
    );
    expect(container.textContent).toBe('ABC');
  });

  it('draws one unbroken group until the parts break it', () => {
    const { container: one } = render(<OtpField.Root maxLength={6} />);
    expect(row(one).children).toHaveLength(1);
    expect(row(one).children[0]?.children).toHaveLength(6);

    cleanup();
    const { container: split } = render(
      <OtpField.Root maxLength={6}>{twoGroups(3)}</OtpField.Root>,
    );
    expect(row(split).children).toHaveLength(3);
  });

  it('masks the characters without changing the code it holds', () => {
    const onValueChange = vi.fn();
    const { container } = render(
      <OtpField.Root maxLength={4} mask physicalKeyboard onValueChange={onValueChange} />,
    );
    type(container, '1234');
    expect(onValueChange).toHaveBeenCalledWith('1234', expect.objectContaining({ reason: 'type' }));
    expect(container.textContent).toBe('••••');
  });

  it('flows a pasted code across every slot, dropping what the pattern refuses', () => {
    const onValueChange = vi.fn();
    const { container } = render(
      <OtpField.Root maxLength={6} physicalKeyboard onValueChange={onValueChange}>
        {twoGroups(3)}
      </OtpField.Root>,
    );
    type(container, '12 34-56');
    expect(onValueChange).toHaveBeenCalledWith(
      '123456',
      expect.objectContaining({ reason: 'type' }),
    );
    expect(container.textContent).toBe('123456');
  });

  it('keeps every slot a face, so the whole row stays one control', () => {
    const { container } = render(
      <OtpField.Root maxLength={6} physicalKeyboard>
        {twoGroups(3)}
      </OtpField.Root>,
    );
    const faces = Array.from(row(container).children).slice(2) as HTMLElement[];
    expect(faces).toHaveLength(3);
    for (const face of faces) {
      expect(getComputedStyle(face).pointerEvents).toBe('none');
    }
  });

  it('lands the caret from a press anywhere on the row, and blinks it nowhere else', () => {
    const { container } = render(<OtpField.Root maxLength={4} physicalKeyboard />);
    const input = entry(container) as HTMLInputElement;
    expect(carets(container)).toHaveLength(0);

    fireEvent.click(row(container).children[1] as HTMLElement);
    expect(document.activeElement).toBe(input);
    expect(carets(container)).toHaveLength(1);

    fireEvent.blur(input);
    expect(carets(container)).toHaveLength(0);
  });

  it('names the whole field once, on the entry that owns the text', () => {
    render(<OtpField.Root maxLength={4} physicalKeyboard label="Code PIN" />);
    expect(screen.getAllByLabelText('Code PIN')).toHaveLength(1);
  });

  it('names the row where there is no entry to name', () => {
    render(<OtpField.Root maxLength={4} label="Code PIN" />);

    expect(screen.getByRole('group', { name: 'Code PIN' })).toBeTruthy();
  });

  it('takes the focus back once a refused code can be typed again', () => {
    const code = <OtpField.Root maxLength={4} physicalKeyboard autoFocus />;
    const { container, rerender } = render(code);
    rerender(<OtpField.Root maxLength={4} physicalKeyboard autoFocus disabled />);
    entry(container)?.blur();

    rerender(code);

    expect(document.activeElement).toBe(entry(container));
  });

  it('leaves the focus where it is when it never asked for it', () => {
    const { container, rerender } = render(
      <OtpField.Root maxLength={4} physicalKeyboard disabled />,
    );

    rerender(<OtpField.Root maxLength={4} physicalKeyboard />);

    expect(document.activeElement).not.toBe(entry(container));
  });

  it.each([
    [true, 'one-time-code'],
    [false, 'off'],
  ])('offers the code of a text message only when asked: %s', (smsAutofill, offered) => {
    const { container } = render(
      <OtpField.Root maxLength={4} physicalKeyboard smsAutofill={smsAutofill} />,
    );

    expect(entry(container)?.getAttribute('autocomplete')).toBe(offered);
  });

  it('opens the digits only for a code made of digits', () => {
    const { container: digits } = render(<OtpField.Root maxLength={4} physicalKeyboard />);
    const { container: letters } = render(
      <OtpField.Root maxLength={4} physicalKeyboard pattern={REGEXP_ONLY_CHARS} />,
    );

    expect(entry(digits)?.inputMode).toBe('numeric');
    expect(entry(letters)?.inputMode).toBe('text');
  });

  it('takes the code as it is typed, and stops while it is checked', () => {
    const { container, rerender } = render(<OtpField.Root maxLength={4} physicalKeyboard />);
    const input = entry(container);
    const free = input?.readOnly;

    rerender(<OtpField.Root maxLength={4} physicalKeyboard disabled />);

    expect([free, input?.readOnly]).toEqual([false, true]);
    expect(input?.getAttribute('autocorrect')).toBe('off');
    expect(input?.getAttribute('spellcheck')).toBe('false');
  });

  it('is one stop for the keyboard, the entry', () => {
    const { container } = render(<OtpField.Root maxLength={4} physicalKeyboard />);

    expect(entry(container)?.nextElementSibling?.getAttribute('tabindex')).toBe('-1');
  });

  it('says that its code was not refused until it is', () => {
    const { container } = render(<OtpField.Root maxLength={4} physicalKeyboard />);

    expect(entry(container)?.getAttribute('aria-invalid')).toBe('false');
  });

  it('mounts no entry at all where there is no keyboard', () => {
    const { container } = render(<OtpField.Root maxLength={4} />);
    expect(entry(container)).toBeNull();
  });

  it('reports a complete code once, and again only after it drops below full', () => {
    const onComplete = vi.fn();
    const view = render(<OtpField.Root maxLength={4} value="123" onComplete={onComplete} />);
    expect(onComplete).not.toHaveBeenCalled();

    view.rerender(<OtpField.Root maxLength={4} value="1234" onComplete={onComplete} />);
    view.rerender(<OtpField.Root maxLength={4} value="1234" onComplete={onComplete} />);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith('1234');

    view.rerender(<OtpField.Root maxLength={4} value="123" onComplete={onComplete} />);
    view.rerender(<OtpField.Root maxLength={4} value="1234" onComplete={onComplete} />);
    expect(onComplete).toHaveBeenCalledTimes(2);
  });

  it('takes no keystroke while it is disabled', () => {
    const onValueChange = vi.fn();
    const { container } = render(
      <OtpField.Root maxLength={4} disabled physicalKeyboard onValueChange={onValueChange} />,
    );
    type(container, '12');
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('refuses a part written outside a root', () => {
    expect(() =>
      render(
        <OtpField.Group>
          <OtpField.Slot />
        </OtpField.Group>,
      ),
    ).toThrow('<OtpField.Group> must be used inside <OtpField.Root>');
  });

  it('refuses a slot written outside a group', () => {
    expect(() =>
      render(
        <OtpField.Root maxLength={4}>
          <OtpField.Slot />
        </OtpField.Root>,
      ),
    ).toThrow('useOtpSlot() must be called inside an <OtpField.Group>');
  });
});
