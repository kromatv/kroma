import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { m } from '#site/paraglide/messages';
import { DeviceWords, type DeviceWordsProps } from './device-words.component';

vi.mock('#site/components/localized-link', () => ({
  L: ({ to, children }: Readonly<{ to: string; children: string }>) => <a href={to}>{children}</a>,
}));

const show = (words: Partial<DeviceWordsProps>) =>
  render(
    <DeviceWords title="KROMA for a toaster" body="Films on toast." {...words}>
      <button type="button">Get it</button>
    </DeviceWords>,
  );

const paragraphs = () => [...document.querySelectorAll('p')].map((p) => p.textContent);
const steps = () => screen.queryAllByRole('listitem').map((step) => step.textContent);

describe('DeviceWords', () => {
  it('says what the device must be, when it must be something', () => {
    show({ needs: 'Two slots' });

    expect(paragraphs()).toEqual(['Films on toast.', 'Two slots']);
  });

  it('shows how to install it, step by step', () => {
    show({ steps: ['Plug it in', 'Push the lever'], guide: '/docs/toaster' });

    expect(screen.getByRole('heading', { name: m.download_install_help() })).toBeDefined();
    expect(document.querySelector('details')).toBeNull();
    expect(steps()).toEqual(['Plug it in', 'Push the lever']);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/docs/toaster');
  });

  it('says nothing more about an app that needs no help', () => {
    show({});

    expect(paragraphs()).toEqual(['Films on toast.']);
    expect(screen.queryByText(m.download_install_help())).toBeNull();
  });
});
