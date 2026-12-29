import { render } from '@testing-library/react';
import { useContext } from 'react';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { ScrolledReport } from '#ui/lib/scroll/scrolled-report';
import { press } from '#ui/testing';
import { TopFade } from './top-fade.component';

const bands = (container: HTMLElement) =>
  [...container.querySelectorAll('div')].filter((el) =>
    (el.getAttribute('style') ?? '').includes('linear-gradient'),
  );

const Scroller = () => {
  const report = useContext(ScrolledReport);
  return (
    <>
      <button type="button" aria-label="down" onClick={() => report?.(true)} />
      <button type="button" aria-label="up" onClick={() => report?.(false)} />
    </>
  );
};

describe('TopFade', () => {
  it('draws its band over a page that does not mask itself', () => {
    const { container } = render(
      <TopFade inset={104}>
        <Text>page</Text>
      </TopFade>,
    );

    expect(bands(container)).toHaveLength(1);
  });

  it('leaves the fade to the content where the content masks itself', () => {
    const { container } = render(
      <TopFade inset={104} masked>
        <Text>page</Text>
      </TopFade>,
    );

    expect(bands(container)).toHaveLength(0);
  });

  it('says when its scroller leaves its start and when it is back', () => {
    const onScrolled = vi.fn();
    render(
      <TopFade onScrolled={onScrolled}>
        <Scroller />
      </TopFade>,
    );

    press('down');
    press('up');

    expect(onScrolled.mock.calls).toEqual([[false], [true], [false]]);
  });
});
