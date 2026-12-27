import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { Combobox } from '#ui/components/organisms/combobox';
import { DatePicker } from '#ui/components/organisms/date-picker';
import { LanguagePicker } from '#ui/components/organisms/language-picker';
import { WORLD } from '#ui/components/organisms/language-picker/language-picker.fixtures';
import { Menu } from '#ui/components/organisms/menu';
import { Popover } from '#ui/components/organisms/popover';
import { ReactionPicker } from '#ui/components/organisms/reaction-picker';
import { Select } from '#ui/components/organisms/select';
import { TagField } from '#ui/components/organisms/tag-field';
import { KitProvider } from '#ui/configure';
import { I18nProvider } from '#ui/services/i18n';
import { createInputTestHost } from '#ui/testing-input';

function Phone({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <KitProvider config={{ surfaces: 'dialog', formFactor: 'phone' }}>
      <I18nProvider locale="en">{children}</I18nProvider>
    </KitProvider>
  );
}

const { render } = createInputTestHost({ wrapper: Phone });

const CONTROLS = {
  popover: (
    <Popover.Root label="Details">
      <Popover.Trigger asChild>
        <IconButton icon="info-circle" label="Details" />
      </Popover.Trigger>
      <Popover.Popup>
        <Text>Recorded in 1998</Text>
      </Popover.Popup>
    </Popover.Root>
  ),
  menu: (
    <Menu.Root label="Details">
      <Menu.Trigger />
      <Menu.Item icon="refresh">Retry</Menu.Item>
    </Menu.Root>
  ),
  select: (
    <Select.Root label="Details" defaultValue="all">
      <Select.Trigger />
      <Select.Item value="all">All</Select.Item>
    </Select.Root>
  ),
  'date picker': (
    <DatePicker.Root label="Details" defaultValue="2026-11-12">
      <DatePicker.Trigger />
      <DatePicker.Popup />
    </DatePicker.Root>
  ),
  'reaction picker': (
    <ReactionPicker.Root label="Details">
      <ReactionPicker.Trigger icon="thumb-up" />
      <ReactionPicker.Item value="like" icon="thumb-up" label="Like" />
    </ReactionPicker.Root>
  ),
  'language picker': (
    <LanguagePicker.Root locales={WORLD} label="Details" defaultValue="fr">
      <LanguagePicker.Trigger />
    </LanguagePicker.Root>
  ),
  combobox: (
    <Combobox.Root label="Details">
      <Combobox.Item value="drama">Drama</Combobox.Item>
    </Combobox.Root>
  ),
  'tag field': (
    <TagField.Root label="Details">
      <TagField.Item value="drama">Drama</TagField.Item>
    </TagField.Root>
  ),
};

describe('what opens in a dialog on a phone', () => {
  it.each(Object.entries(CONTROLS))('shows a close button: %s', async (_name, control) => {
    render(control);
    fireEvent.click(screen.getByLabelText(/^Details/));
    const panel = screen.getAllByRole('dialog').at(-1) ?? document.body;

    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
