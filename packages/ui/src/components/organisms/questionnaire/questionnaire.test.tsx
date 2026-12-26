import { fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import { createInputTestHost } from '#ui/testing-input';
import { onScreen } from '#ui/testing';
import { English } from '#ui/english.fixture';
import { Questionnaire, useQuestionnaire } from './questionnaire.component';
import { Plan } from './questionnaire.fixtures';

const { render: renderRaw } = createInputTestHost({ wrapper: English });

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const pick = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const shown = (text: string) => screen.queryByText(text) !== null;
const checked = (role: 'radio' | 'checkbox', name: string) =>
  screen.getByRole(role, { name }).getAttribute('aria-checked');

const REQUIRED = 'Answer this question to continue.';

describe('one item at a time', () => {
  it('draws only the item showing, and says how far along it is', () => {
    render(<Plan />);

    expect(shown('What should the agent build next?')).toBe(true);
    expect(shown('When should work begin?')).toBe(false);
    expect(screen.getByRole('progressbar', { name: 'Question 1 of 3' })).toBeTruthy();
  });

  it('moves on once the item showing is answered', () => {
    render(<Plan />);
    pick('Tool call timeline');

    press('Next');

    expect(shown('What should every progress update include?')).toBe(true);
    expect(screen.getByRole('progressbar', { name: 'Question 2 of 3' })).toBeTruthy();
  });

  it('goes back to the item before, keeping its answer', () => {
    render(<Plan defaultItem="signals" defaultValue={{ direction: 'approvals' }} />);

    press('Previous');

    expect(checked('radio', 'Approval checkpoints')).toBe('true');
  });
});

describe('a required item', () => {
  it('refuses Next while it is unanswered, and says why', () => {
    render(<Plan />);

    press('Next');

    expect(shown(REQUIRED)).toBe(true);
    expect(shown('What should the agent build next?')).toBe(true);
  });

  it('drops the error as soon as an answer is picked', () => {
    render(<Plan />);
    press('Next');

    pick('Approval checkpoints');

    expect(shown(REQUIRED)).toBe(false);
  });

  it('sends Submit back to the first one left unanswered', () => {
    const onSubmit = vi.fn();
    render(<Plan defaultItem="timing" onSubmit={onSubmit} />);
    pick('Start now');

    press('Save plan');

    expect(onSubmit).not.toHaveBeenCalled();
    expect(shown('What should the agent build next?')).toBe(true);
    expect(shown(REQUIRED)).toBe(true);
  });
});

describe('an optional item', () => {
  it('is the only one offering Skip', () => {
    render(<Plan defaultItem="signals" />);

    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
  });

  it('is handed to onSubmit as skipped once Skip passed it over', () => {
    const onSubmit = vi.fn();
    render(
      <Plan defaultItem="signals" defaultValue={{ direction: 'handoffs' }} onSubmit={onSubmit} />,
    );
    press('Skip');
    pick('Add it to the backlog');

    press('Save plan');

    expect(onSubmit).toHaveBeenCalledWith(
      { direction: 'handoffs', timing: 'backlog' },
      { skipped: ['signals'] },
    );
  });
});

describe('a multiple item', () => {
  it('holds every choice ticked, as a list', () => {
    const onValueChange = vi.fn();
    render(<Plan defaultItem="signals" onValueChange={onValueChange} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Progress' }));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Risks' }));

    expect(onValueChange).toHaveBeenLastCalledWith(
      { signals: ['progress', 'risks'] },
      expect.anything(),
    );
    expect(checked('checkbox', 'Progress')).toBe('true');
  });
});

describe('a written answer', () => {
  it('replaces the pick it is written over', () => {
    render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <Plan defaultValue={{ direction: 'approvals' }} />
      </KitProvider>,
    );
    const entry = screen.getByLabelText('Another agent feature');

    fireEvent.change(entry, { target: { value: 'Cost tracking' } });

    expect(checked('radio', 'Approval checkpoints')).toBe('false');
    expect(screen.getByDisplayValue('Cost tracking')).toBeTruthy();
  });

  it('is no answer once it is erased', () => {
    render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <Plan defaultValue={{ direction: 'Cost tracking' }} />
      </KitProvider>,
    );

    fireEvent.change(screen.getByLabelText('Another agent feature'), { target: { value: '' } });
    press('Next');

    expect(shown(REQUIRED)).toBe(true);
  });
});

function Conditional({ runtime }: Readonly<{ runtime: string }>) {
  return (
    <Questionnaire.Root defaultValue={{ runtime }}>
      <Questionnaire.Status />
      {['runtime', 'environment', 'approval'].map((name) => (
        <Questionnaire.Item
          key={name}
          name={name}
          disabled={name === 'environment' && runtime !== 'cloud'}
        >
          <Questionnaire.Title>{name}</Questionnaire.Title>
        </Questionnaire.Item>
      ))}
      <Questionnaire.Actions>
        <Questionnaire.Next />
      </Questionnaire.Actions>
    </Questionnaire.Root>
  );
}

describe('a disabled item', () => {
  it('is passed over and left out of the count', () => {
    render(<Conditional runtime="local" />);

    press('Next');

    expect(shown('approval')).toBe(true);
    expect(screen.getByRole('progressbar', { name: 'Question 2 of 2' })).toBeTruthy();
  });

  it('comes back into the flow when it applies again', () => {
    render(<Conditional runtime="cloud" />);

    press('Next');

    expect(shown('environment')).toBe(true);
  });
});

function Resume({ onReset }: Readonly<{ onReset: () => void }>) {
  return (
    <Questionnaire.Root defaultValue={{ change: 'incremental' }} onReset={onReset}>
      <Questionnaire.Item name="change" required>
        <Questionnaire.Title>What kind of migration is this?</Questionnaire.Title>
        <Questionnaire.Choices>
          <Questionnaire.Choice value="incremental">Incremental migration</Questionnaire.Choice>
          <Questionnaire.Choice value="cutover">Single cutover</Questionnaire.Choice>
        </Questionnaire.Choices>
      </Questionnaire.Item>
      <Questionnaire.Actions>
        <Questionnaire.Reset />
      </Questionnaire.Actions>
    </Questionnaire.Root>
  );
}

describe('Reset', () => {
  it('takes no press while nothing has changed', () => {
    render(<Resume onReset={vi.fn()} />);

    expect(
      screen.getByRole('button', { name: 'Reset changes' }).getAttribute('aria-disabled'),
    ).toBe('true');
  });

  it('puts the answers back to defaultValue', () => {
    const onReset = vi.fn();
    render(<Resume onReset={onReset} />);
    pick('Single cutover');

    press('Reset changes');

    expect(checked('radio', 'Incremental migration')).toBe('true');
    expect(onReset).toHaveBeenCalledOnce();
  });
});

describe('a controlled item', () => {
  it('asks the caller to move rather than moving itself', () => {
    const onItemChange = vi.fn();
    render(
      <Plan
        item="direction"
        onItemChange={onItemChange}
        defaultValue={{ direction: 'approvals' }}
      />,
    );

    press('Next');

    expect(onItemChange).toHaveBeenCalledWith('signals', expect.anything());
    expect(shown('What should the agent build next?')).toBe(true);
  });
});

function Readout() {
  const { item, statusOf } = useQuestionnaire();
  return <>{`${item}: ${statusOf(item)}`}</>;
}

describe('useQuestionnaire', () => {
  it('reads where the item showing stands', () => {
    render(
      <Questionnaire.Root defaultValue={{ scope: 'tests' }}>
        <Questionnaire.Item name="scope">
          <Questionnaire.Title>What may the agent change?</Questionnaire.Title>
        </Questionnaire.Item>
        <Readout />
      </Questionnaire.Root>,
    );

    expect(shown('scope: answered')).toBe(true);
  });

  it('says an item was passed over until it is answered, and starts again on Reset', () => {
    render(
      <Questionnaire.Root>
        <Questionnaire.Item name="scope">
          <Questionnaire.Title>What may the agent change?</Questionnaire.Title>
          <Questionnaire.Choices>
            <Questionnaire.Choice value="tests">Tests</Questionnaire.Choice>
          </Questionnaire.Choices>
        </Questionnaire.Item>
        <Questionnaire.Item name="depth" />
        <Questionnaire.Actions>
          <Questionnaire.Previous />
          <Questionnaire.Skip />
          <Questionnaire.Reset />
        </Questionnaire.Actions>
        <Readout />
      </Questionnaire.Root>,
    );

    press('Skip');
    press('Previous');
    const passed = shown('scope: skipped');
    pick('Tests');
    const picked = shown('scope: answered');
    press('Reset changes');

    expect([passed, picked, shown('scope: unanswered')]).toEqual([true, true, true]);
  });
});

describe('a part outside its Root', () => {
  it('says so rather than rendering nothing', () => {
    expect(() => render(<Questionnaire.Next />)).toThrow(
      '<Questionnaire.Next> must be used inside <Questionnaire.Root>',
    );
  });
});
