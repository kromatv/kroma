import { useLockNavigator } from '@kromatv/spatial-nav/react';
import { render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { expect, it } from 'vitest';

function Surface() {
  const { lock, unlock } = useLockNavigator();
  lock();
  unlock();
  return <Text testID="label">hello</Text>;
}

it('no-ops with no navigator above it, so a dialog still opens on a phone', () => {
  render(<Surface />);

  expect(screen.getByTestId('label')).toBeTruthy();
});
