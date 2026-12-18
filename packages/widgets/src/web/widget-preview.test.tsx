// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SAMPLE_BUNDLE, SAMPLE_DATA } from './sample.fixture';
import { WidgetPreview } from './widget-preview.component';

describe('WidgetPreview', () => {
  it('draws the family at its iPhone size with the bound texts', () => {
    render(
      <WidgetPreview bundle={SAMPLE_BUNDLE} kind="sample" family="small" data={SAMPLE_DATA} />,
    );

    const title = screen.getByText('The Bear');
    const frame = document.querySelector('[style*="width: 170px"]');

    expect(title).toBeTruthy();
    expect(frame?.getAttribute('style')).toContain('height: 170px');
  });

  it('draws nothing for a family the widget does not offer', () => {
    const { container } = render(
      <WidgetPreview bundle={SAMPLE_BUNDLE} kind="sample" family="large" data={SAMPLE_DATA} />,
    );

    expect(container.childElementCount).toBe(0);
  });

  it('fills the progress bar to the bound fraction', () => {
    render(
      <WidgetPreview bundle={SAMPLE_BUNDLE} kind="sample" family="small" data={SAMPLE_DATA} />,
    );

    const bar = screen.getByRole('progressbar');

    expect(bar.getAttribute('aria-valuenow')).toBe('40');
  });

  it('loads an image file through the URL the page gives it', () => {
    const imageUrl = vi.fn((file: string) => `/images/${file}`);

    render(
      <WidgetPreview
        bundle={SAMPLE_BUNDLE}
        kind="sample"
        family="small"
        data={SAMPLE_DATA}
        imageUrl={imageUrl}
      />,
    );

    expect(imageUrl).toHaveBeenCalledWith('a1b2c3.jpg');
  });

  it('opens the widget target when the widget is tapped', () => {
    const onOpen = vi.fn();
    render(
      <WidgetPreview
        bundle={SAMPLE_BUNDLE}
        kind="sample"
        family="small"
        data={SAMPLE_DATA}
        onOpen={onOpen}
      />,
    );

    fireEvent.click(screen.getByRole('link'));

    expect(onOpen).toHaveBeenCalledWith('kroma://player/1');
  });

  it('gives every repeated row its own target', () => {
    const onOpen = vi.fn();
    render(
      <WidgetPreview
        bundle={SAMPLE_BUNDLE}
        kind="sample"
        family="medium"
        data={SAMPLE_DATA}
        onOpen={onOpen}
      />,
    );

    fireEvent.click(screen.getByText('Shogun'));

    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(onOpen).toHaveBeenCalledWith('kroma://player/3');
  });

  it('draws a Lock Screen family in white with no fill', () => {
    const { container } = render(
      <WidgetPreview
        bundle={SAMPLE_BUNDLE}
        kind="sample"
        family="rectangular"
        data={SAMPLE_DATA}
      />,
    );

    const detail = screen.getByText('S2 · E5');

    expect(detail.getAttribute('style')).toContain('color: rgba(255, 255, 255, 0.48)');
    expect(container.innerHTML).not.toContain('background-color');
  });
});
