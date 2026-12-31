import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { layout, onScreen } from '#ui/testing';
import { AvatarPicker, type AvatarPickerRootProps } from './avatar-picker.component';

function Pictures(props: Readonly<Omit<AvatarPickerRootProps, 'label' | 'children'>>) {
  return (
    <AvatarPicker.Root label="Your picture" {...props}>
      <AvatarPicker.Group>
        <AvatarPicker.GroupLabel>Say hello</AvatarPicker.GroupLabel>
        <AvatarPicker.Item value="wave" src="/wave.webp" motion="/wave.avif" label="Say hello, 1" />
        <AvatarPicker.Item value="hug" src="/hug.webp" motion="/hug.avif" label="Say hello, 2" />
      </AvatarPicker.Group>
    </AvatarPicker.Root>
  );
}

function open(props: Parameters<typeof Pictures>[0] = {}) {
  const view = render(onScreen(<Pictures {...props} />));
  const grid = screen.getByText('Say hello').nextElementSibling;
  layout(grid ?? expect.unreachable('no grid under the title'), { width: 520 });
  return view;
}

const tile = (name: string) => screen.getByRole('radio', { name });
const pictures = (name: string) =>
  [...tile(name).querySelectorAll('img')].map((img) => img.getAttribute('src'));

describe('<AvatarPicker>', () => {
  it('offers its avatars as one named choice, under the title of their group', () => {
    open();

    expect(screen.getByRole('radiogroup', { name: 'Your picture' })).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
  });

  it('holds the avatar pressed in place of the last', () => {
    const onValueChange = vi.fn();
    open({ defaultValue: 'wave', onValueChange });

    fireEvent.click(tile('Say hello, 2'));

    expect(onValueChange).toHaveBeenCalledWith('hug', expect.anything());
    expect(tile('Say hello, 2').getAttribute('aria-checked')).toBe('true');
    expect(tile('Say hello, 1').getAttribute('aria-checked')).toBe('false');
  });

  it('draws what an avatar holds in place of a picture with an address', () => {
    render(
      onScreen(
        <AvatarPicker.Root label="Your icon" aspect={2}>
          <AvatarPicker.Group>
            <AvatarPicker.GroupLabel>Say hello</AvatarPicker.GroupLabel>
            <AvatarPicker.Item value="crown" label="Crown">
              <i>drawn</i>
            </AvatarPicker.Item>
          </AvatarPicker.Group>
        </AvatarPicker.Root>,
      ),
    );
    const grid = screen.getByText('Say hello').nextElementSibling;
    layout(grid ?? expect.unreachable('no grid under the title'), { width: 520 });

    expect(tile('Crown').textContent).toBe('drawn');
    expect(pictures('Crown')).toEqual([]);
  });

  it('follows the value it is given', () => {
    const { rerender } = open({ value: null });

    rerender(onScreen(<Pictures value="hug" />));

    expect(tile('Say hello, 2').getAttribute('aria-checked')).toBe('true');
  });

  it('moves the one chosen and leaves the others still', () => {
    open({ defaultValue: 'hug' });

    expect(pictures('Say hello, 1')).toEqual(['/wave.webp']);
    expect(pictures('Say hello, 2')).toEqual(['/hug.webp', '/hug.avif']);
  });
});
