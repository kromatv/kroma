import { act, render, screen } from '@testing-library/react';
import { AccessibilityInfo, Text } from 'react-native';
import { beforeEach, expect, it, vi } from 'vitest';
import { FadeThrough } from './fade-through.component';

const words = (value: string) => (
  <FadeThrough value={value}>{(one) => <Text>{one}</Text>}</FadeThrough>
);

const opacityOf = (value: string) => screen.getByText(value).parentElement?.style.opacity;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

it('takes the words that stood there away before it shows the next', () => {
  const { rerender } = render(words('Heat'));

  rerender(words('Ronin'));
  const leaving = opacityOf('Heat');
  act(() => void vi.advanceTimersByTime(200));

  expect(leaving).toBe('0');
  expect(screen.queryByText('Heat')).toBeNull();
  expect(opacityOf('Ronin')).toBe('1');
});

it('keeps the words it had when they are asked for again on their way out', () => {
  const { rerender } = render(words('Heat'));

  rerender(words('Ronin'));
  rerender(words('Heat'));

  expect(opacityOf('Heat')).toBe('1');
});

it('changes them at once for who asked for less motion', async () => {
  const motion = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const { rerender } = render(words('Heat'));
  await act(async () => void (await motion.mock.results[0]?.value));

  rerender(words('Ronin'));

  expect(opacityOf('Ronin')).toBe('1');
});
