// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { StyleSheet } from 'react-native';
import { expect, it } from 'vitest';
import { breakpoint } from '#ui/core/tokens';
import { createStyleTestHost } from '#ui/testing-style';
import { useAskedStyle } from './asked-style.hook';

it('follows a value that changes with the width, and hands back what is no style', () => {
  const { renderHook, pinDesignWidth } = createStyleTestHost();
  pinDesignWidth(0);
  const box = { gap: { base: 8, lg: 24 }, testID: 'card' };
  const { result } = renderHook(() => useAskedStyle(box));
  const narrow = StyleSheet.flatten(result.current.asked);

  act(() => pinDesignWidth(breakpoint.lg));

  expect(narrow).toMatchObject({ gap: 8 });
  expect(StyleSheet.flatten(result.current.asked)).toMatchObject({ gap: 24 });
  expect(result.current.rest).toEqual({ testID: 'card' });
});
