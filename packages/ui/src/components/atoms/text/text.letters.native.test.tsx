import { render } from '@testing-library/react';
import { StyleSheet, type TextProps } from 'react-native';
import { beforeEach, expect, it, vi } from 'vitest';
import { Text } from './text.component';

const seen = vi.hoisted(() => {
  const props: TextProps[] = [];
  return { props };
});

vi.mock('react-native', async (original) => ({
  ...(await original<typeof import('react-native')>()),
  Text: (props: TextProps) => {
    seen.props.push(props);
    return null;
  },
}));

const drawn = () => StyleSheet.flatten(seen.props.at(-1)?.style);

beforeEach(() => {
  seen.props.length = 0;
});

it('leaves room for the foot of a letter in a large title cut to a few lines', () => {
  render(
    <Text variant="hero" lines={2} mb={14}>
      Salt and Honey
    </Text>,
  );

  expect(drawn()).toMatchObject({ paddingBottom: 7, marginBottom: 7 });
});

it('leaves a title alone whose lines are as tall as its letters', () => {
  render(
    <Text variant="h1" lines={2} mb={14}>
      Night Harbour
    </Text>,
  );

  expect(drawn()).toMatchObject({ marginBottom: 14 });
  expect(drawn()).not.toHaveProperty('paddingBottom');
});
