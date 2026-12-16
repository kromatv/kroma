// @vitest-environment jsdom

import {
  type ButtonBrand,
  type SignInButton,
  type SignInMethod,
  signInButtons,
} from '@kromatv/client/accounts';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type AppPlatform, AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { ProviderButton } from './provider-button.component';

const SERVER: AppPlatform = testPlatform({ imageUrl: (path) => `https://kroma.test${path}` });
const NO_SERVER: AppPlatform = testPlatform({ imageUrl: () => null });

const GOOGLE: ButtonBrand = {
  dark: { fill: '#131314', stroke: '#8E918F', ink: '#E3E3E3', logo: '/logos/google/dark.png' },
  light: { fill: '#FFFFFF', stroke: '#747775', ink: '#1F1F1F', logo: '/logos/google/light.png' },
};

const input = createInputTestHost();
const still = () => undefined;

afterEach(cleanup);

function provider(method: Partial<SignInMethod>): SignInButton {
  const [button] = signInButtons({
    methods: [{ id: 'p0', kind: 'oidc', label: 'Home', icon: 'home', ...method }],
  });
  if (!button) {
    throw new Error('not a provider');
  }
  return button;
}

interface Shown {
  method?: Partial<SignInMethod>;
  ground?: 'light' | 'dark';
  platform?: AppPlatform;
  loading?: boolean;
  onPress?: () => void;
}

function show({ method = {}, ground = 'dark', platform = SERVER, ...press }: Shown) {
  const { container } = input.render(
    onScreen(
      <KitProvider config={{ ground }}>
        <AppPlatformContext value={platform}>
          <ProviderButton provider={provider(method)} onPress={press.onPress ?? still} {...press} />
        </AppPlatformContext>
      </KitProvider>,
    ),
  );
  return {
    logo: container.querySelector('img')?.getAttribute('src') ?? null,
    glyph: container.querySelector('svg'),
  };
}

describe('ProviderButton', () => {
  it('paints a brand in the look its owner asks for on a dark ground', () => {
    expect(show({ method: { brand: GOOGLE } }).logo).toBe(
      'https://kroma.test/logos/google/dark.png',
    );
  });

  it('paints a brand in its light look on a light ground', () => {
    const { logo } = show({ method: { brand: GOOGLE }, ground: 'light' });

    expect(logo).toBe('https://kroma.test/logos/google/light.png');
  });

  it('sets the logo of a provider with no brand on a tile', () => {
    expect(show({ method: { image: '/logos/home.svg' } }).logo).toBe(
      'https://kroma.test/logos/home.svg',
    );
  });

  it('shows the icon of a provider with no logo', () => {
    const { logo, glyph } = show({});

    expect(logo).toBeNull();
    expect(glyph).not.toBeNull();
  });

  it('shows the icon when the shell cannot reach the logo', () => {
    expect(show({ method: { image: '/logos/home.svg' }, platform: NO_SERVER }).logo).toBeNull();
  });

  it('says which provider it continues with', () => {
    show({});

    expect(screen.getByText('Continue with Home')).toBeTruthy();
  });

  it('hands a press to the screen', () => {
    const onPress = vi.fn();
    show({ onPress });

    input.clearPressGuard();
    fireEvent.click(screen.getByText('Continue with Home'));

    expect(onPress).toHaveBeenCalledOnce();
  });

  it('holds a press while its sign-in is on its way', () => {
    const onPress = vi.fn();
    show({ method: { brand: GOOGLE }, loading: true, onPress });

    input.clearPressGuard();
    fireEvent.click(screen.getByText('Continue with Home'));

    expect(onPress).not.toHaveBeenCalled();
  });
});
