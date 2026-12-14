// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { Surface } from '#ui/components/atoms/surface';

afterEach(cleanup);

describe('<Surface asChild>', () => {
  it('draws its card on the child, with no element of its own', () => {
    const { container, getByTestId } = render(
      <Surface asChild pad="none" p={16} row>
        <Box testID="child" />
      </Surface>,
    );
    const style = getComputedStyle(getByTestId('child'));

    expect(container.querySelectorAll('*')).toHaveLength(1);
    expect(style.flexDirection).toBe('row');
    expect(style.paddingLeft).toBe('16px');
    expect(style.borderTopLeftRadius).not.toBe('0px');
  });
});
