import { render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { useKeyLabels } from './use-key-labels.hook';

const Modifier = () => useKeyLabels().modifier;

it('prints the keys of a PC on the server, and the ones of this machine in the page', () => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');

  const served = renderToString(<Modifier />);
  const { container } = render(<Modifier />);

  expect([served, container.textContent]).toEqual(['Ctrl', '⌘']);
});
