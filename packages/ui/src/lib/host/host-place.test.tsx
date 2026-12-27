import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useHostPlace } from './host-place.hook';

vi.mock('react-native-web', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  unstable_TextAncestorContext: undefined,
}));

const Where = () => JSON.stringify(useHostPlace());

it('knows no Text around it on a react-native-web without our patch', () => {
  const { container } = render(<Where />);

  expect(container.textContent).toBe('{"direction":"ltr","insideText":false}');
});
