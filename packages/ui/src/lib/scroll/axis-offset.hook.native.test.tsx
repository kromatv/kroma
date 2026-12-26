// @vitest-environment jsdom
import { fireEvent, render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useAxisOffset } from './axis-offset.hook';

it('follows a page the scroll itself moves', () => {
  const extentRef = { current: { offset: 0, viewport: 400, content: 900 } };
  const onScrolledChange = vi.fn();
  const Page = () => {
    const { Scroller, onScroll } = useAxisOffset('y', {
      inner: { current: null },
      extentRef,
      onScrolledChange,
    });
    return <Scroller testID="page" onScroll={onScroll} />;
  };
  const { getByTestId } = render(<Page />);

  fireEvent.scroll(getByTestId('page'), { target: { scrollTop: 120 } });

  expect(extentRef.current.offset).toBe(120);
  expect(onScrolledChange).toHaveBeenCalledWith(true);
});
