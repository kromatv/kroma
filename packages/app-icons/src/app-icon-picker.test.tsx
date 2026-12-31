import { I18nProvider } from '@kromatv/ui';
import { onScreen } from '@kromatv/ui/testing';
import type { FocusHandle } from '@kromatv/ui/kit';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { layout } from '@kromatv/ui/testing';

const phone = vi.hoisted(() => ({
  canChange: true,
  read: vi.fn<() => Promise<string | null>>(),
  show: vi.fn<(icon: string | null) => Promise<void>>(),
}));

vi.mock('expo', () => ({ requireOptionalNativeModule: () => phone }));

const { AppIconPicker, canChangeAppIcon } = await import('./index');
const { SQUARE_PICTURES } = await import('./square-pictures');
const { WIDE_PICTURES } = await import('./wide-pictures');

beforeEach(() => {
  phone.read.mockResolvedValue(null);
  phone.show.mockResolvedValue();
});

async function open(pictures = SQUARE_PICTURES, aspect = 1) {
  const entry = createRef<FocusHandle>();
  render(
    onScreen(
      <I18nProvider locale="en">
        <AppIconPicker pictures={pictures} aspect={aspect} entry={entry} />
      </I18nProvider>,
    ),
  );
  await act(() => Promise.resolve());
  for (const { lastElementChild: grid } of screen.getByRole('radiogroup').children) {
    layout(grid ?? expect.unreachable('a group with no icons'), { width: 520 });
  }
  return entry;
}

const icon = (name: string) => screen.getByRole('radio', { name });
const isWorn = (name: string) => icon(name).getAttribute('aria-checked') === 'true';
const lateness = () => screen.queryByText(/restart the TV/);
const refusal = () => screen.queryByText('The icon could not be changed. Try again.');
const choose = (name: string) => act(async () => fireEvent.click(icon(name)));

describe('<AppIconPicker>', () => {
  it('offers every icon, and marks the one the app is installed with', async () => {
    await open();

    expect(canChangeAppIcon).toBe(true);
    expect(screen.getAllByRole('radio')).toHaveLength(Object.keys(SQUARE_PICTURES).length);
    expect(isWorn('Original')).toBe(true);
    expect(refusal()).toBeNull();
    expect(lateness()).toBeNull();
  });

  it('marks the icon a person gave the app before', async () => {
    phone.read.mockResolvedValue('grumpy');

    await open(WIDE_PICTURES, 5 / 3);

    expect(isWorn('Grumpy')).toBe(true);
  });

  it('takes the focus to the icon the app has', async () => {
    phone.read.mockResolvedValue('grumpy');
    const entry = await open(WIDE_PICTURES, 5 / 3);

    act(() => entry.current?.focus());

    expect(document.activeElement).toBe(icon('Grumpy'));
  });

  it('marks the first icon in place of one a later version had', async () => {
    phone.read.mockResolvedValue('popcorn');

    await open();

    expect(isWorn('Original')).toBe(true);
  });

  it('gives the app the icon pressed', async () => {
    await open();

    await choose('Asleep');

    expect(phone.show).toHaveBeenCalledExactlyOnceWith('asleep');
    expect(isWorn('Asleep')).toBe(true);
  });

  it('goes back to the icon of the install', async () => {
    phone.read.mockResolvedValue('starstruck');
    await open();

    await choose('Original');

    expect(phone.show).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('says that the system refused, and marks the icon the app still has', async () => {
    phone.show.mockRejectedValue(new Error('refused'));
    await open();

    await choose('Plush');

    expect(refusal()).toBeTruthy();
    expect(isWorn('Original')).toBe(true);
  });

  it('forgets the refusal once the system takes an icon', async () => {
    phone.show.mockRejectedValueOnce(new Error('refused'));
    await open();
    await choose('Plush');

    await choose('Cheeky');

    expect(refusal()).toBeNull();
    expect(isWorn('Cheeky')).toBe(true);
  });
});
