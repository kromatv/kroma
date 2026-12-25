// @vitest-environment jsdom

import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { inputHost } from '#ui/input-host.fixture';
import { OverlayHost } from '#ui/lib/overlay/overlay-host.component';
import { onScreen, wearsRing } from '#ui/testing';
import { Select } from './select.component';

const { clearPressGuard, render } = inputHost();

function Source({ value }: Readonly<{ value: string }>) {
  return (
    <OverlayHost>
      <Select.Root label="Source" defaultValue={value} defaultOpen presentation="dialog">
        <Select.Trigger />
        <Select.Item value="all">Toutes les sources</Select.Item>
        <Select.Item value="server">kroma_server</Select.Item>
      </Select.Root>
    </OverlayHost>
  );
}

const option = (name: string) => screen.getByRole('option', { name });

describe('a <Select> on a screen that mounts an <OverlayHost>', () => {
  it('lists its options in the host layer, where a television draws its dialogs', () => {
    render(<Source value="all" />);
    clearPressGuard();

    fireEvent.click(option('kroma_server'));

    expect(screen.getByRole('combobox').getAttribute('aria-label')).toBe('Source: kroma_server');
  });

  it('opens with the remote on the picked option', () => {
    render(onScreen(<Source value="server" />, { remote: true }));

    expect(wearsRing(option('kroma_server'))).toBe(true);
    expect(wearsRing(option('Toutes les sources'))).toBe(false);
  });
});
