// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { TextArea } from '#ui/components/atoms/text-area';
import { TextField } from '#ui/components/atoms/text-field';
import { OtpField } from '#ui/components/molecules/otp-field';
import { Combobox } from '#ui/components/organisms/combobox';
import { Field } from './field.component';

afterEach(cleanup);

type Entry = (invalid: boolean) => ReactElement;

const ENTRIES: [string, Entry][] = [
  ['a text field', (invalid) => <TextField label="Port" invalid={invalid} physicalKeyboard />],
  ['a text area', (invalid) => <TextArea label="Port" invalid={invalid} physicalKeyboard />],
  ['a code', (invalid) => <OtpField.Root label="Port" invalid={invalid} physicalKeyboard />],
  [
    'a combobox',
    (invalid) => (
      <Combobox.Root label="Port" invalid={invalid}>
        <Combobox.Item value="4040">4040</Combobox.Item>
      </Combobox.Root>
    ),
  ],
];

const claimed = () => screen.getByLabelText('Port').getAttribute('aria-invalid');

describe('what an entry says of a refused value', () => {
  it.each(ENTRIES)('is said by %s', (_name, entry) => {
    render(entry(true));

    expect(claimed()).toBe('true');
  });

  it.each(ENTRIES)('is taken back by %s', (_name, entry) => {
    render(entry(false));

    expect(claimed()).toBe('false');
  });

  it('comes with the error of the field around it', () => {
    render(
      <Field.Root label="Port" error="The server did not answer.">
        <Field.Input physicalKeyboard />
      </Field.Root>,
    );

    expect(claimed()).toBe('true');
  });
});
