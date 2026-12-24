// @vitest-environment jsdom
import { KIT_FONTS } from '@kromatv/ui/fonts';
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useKitFonts } from './kit-fonts.hook';

const useFonts = vi.hoisted(() => vi.fn());
vi.mock('expo-font', () => ({ useFonts }));

it.each([
  { state: 'waits for the typefaces', answer: [false, null], typeface: 'loading' },
  { state: 'opens once they are loaded', answer: [true, null], typeface: 'settled' },
  {
    state: 'opens without them when one fails',
    answer: [false, new Error('gone')],
    typeface: 'settled',
  },
])('$state', ({ answer, typeface }) => {
  useFonts.mockReturnValue(answer);

  const { result } = renderHook(useKitFonts);

  expect(result.current).toBe(typeface);
  expect(useFonts).toHaveBeenCalledWith(KIT_FONTS);
});
