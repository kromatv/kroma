import { Platform } from 'react-native';
import { expect, it, vi } from 'vitest';
import { filmSurface } from './film-surface';

const platform = vi.hoisted(() => ({ OS: 'android', Version: 0 }));
vi.mock('react-native', () => ({ Platform: platform }));

it('draws a film on a texture where Android leaves a surface at its full size', () => {
  Object.assign(Platform, { OS: 'android', Version: 24 });

  expect(filmSurface()).toBe('textureView');
});

it('draws a film on its own surface from the first Android that scales one', () => {
  Object.assign(Platform, { OS: 'android', Version: 25 });

  expect(filmSurface()).toBe('surfaceView');
});

it('asks for the surface of its own everywhere else', () => {
  Object.assign(Platform, { OS: 'ios', Version: '18.0' });

  expect(filmSurface()).toBe('surfaceView');
});
