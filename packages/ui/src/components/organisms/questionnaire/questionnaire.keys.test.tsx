// @vitest-environment jsdom

import { act, cleanup, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '#ui/services/i18n';
import { onScreen, wearsRing } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { Questionnaire, type QuestionnaireRootProps } from './questionnaire.component';
import { Plan } from './questionnaire.fixtures';

function English({ children }: Readonly<{ children?: ReactNode }>) {
  return <I18nProvider locale="en">{children}</I18nProvider>;
}

const { clearPressGuard, render: renderRaw } = createInputTestHost({ wrapper: English });

const render = (ui: ReactElement, options?: { remote: boolean }) =>
  renderRaw(onScreen(ui, options));

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
  clearPressGuard();
}

const radio = (name: string) => screen.getByRole('radio', { name });

function NextAction(props: Readonly<Omit<QuestionnaireRootProps, 'children'>>) {
  return (
    <Questionnaire.Root {...props}>
      <Questionnaire.Item name="action" required>
        <Questionnaire.Title>What should the agent do next?</Questionnaire.Title>
        <Questionnaire.Choices>
          <Questionnaire.Choice value="inspect">Inspect the implementation</Questionnaire.Choice>
          <Questionnaire.Choice value="tests">Run the relevant tests</Questionnaire.Choice>
          <Questionnaire.Choice value="patch">Prepare the patch</Questionnaire.Choice>
        </Questionnaire.Choices>
        <Questionnaire.Error />
      </Questionnaire.Item>
      <Questionnaire.Actions>
        <Questionnaire.Submit label="Confirm action" />
      </Questionnaire.Actions>
    </Questionnaire.Root>
  );
}

describe('under a D-pad', () => {
  it('walks the choices with the arrows and picks one with OK', () => {
    render(<NextAction shortcuts="numbers" />, { remote: true });
    press('ArrowDown');
    press('ArrowDown');

    press('Enter');

    expect(radio('Run the relevant tests').getAttribute('aria-checked')).toBe('true');
  });

  it('submits the pick from the action under the choices', () => {
    const onSubmit = vi.fn();
    render(<NextAction shortcuts="numbers" onSubmit={onSubmit} />, { remote: true });
    press('ArrowDown');
    press('Enter');
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown']) {
      press(key);
    }

    press('Enter');

    expect(onSubmit).toHaveBeenCalledWith({ action: 'inspect' }, { skipped: [] });
  });

  it('lands the ring on the first choice of the item a move brings in', () => {
    render(<Plan defaultValue={{ direction: 'approvals' }} />, { remote: true });
    press('ArrowDown');
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown']) {
      press(key);
    }

    press('Enter');

    expect(wearsRing(screen.getByRole('checkbox', { name: 'Progress' }))).toBe(true);
  });
});

describe('shortcut keys', () => {
  it('put a key on every choice', () => {
    render(<NextAction shortcuts="letters" />);

    expect(['A', 'B', 'C'].every((key) => screen.queryByText(key) !== null)).toBe(true);
  });

  it('pick the choice a letter names while the focus is in the questionnaire', () => {
    render(<NextAction shortcuts="letters" />);
    act(() => radio('Inspect the implementation').focus());

    press('c');

    expect(radio('Prepare the patch').getAttribute('aria-checked')).toBe('true');
  });

  it('pick the choice a number names', () => {
    render(<NextAction shortcuts="numbers" />);
    act(() => radio('Inspect the implementation').focus());

    press('2');

    expect(radio('Run the relevant tests').getAttribute('aria-checked')).toBe('true');
  });

  it('stay quiet while the focus is somewhere else', () => {
    render(<NextAction shortcuts="letters" />);

    press('b');

    expect(radio('Run the relevant tests').getAttribute('aria-checked')).toBe('false');
  });
});
