import { createTranslator } from '@kromatv/core';
import { compileBundle, kromaTokens } from '@kromatv/widgets';
import { WidgetPreview } from '@kromatv/widgets/web';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { continueData } from './continue-data';
import { client, WATCHING } from './continue.fixture';
import { continueWidget } from './continue.widget';
import { widgetTemplates } from './templates';

const CATALOGS = {
  en: {
    'widgets.continueName': 'Continue watching',
    'widgets.continueDescription': 'Pick up where you left off.',
  },
  fr: {
    'widgets.continueName': 'Reprendre',
    'widgets.continueDescription': 'Reprenez là où vous en étiez.',
  },
};

const BUNDLE = compileBundle(widgetTemplates(CATALOGS), kromaTokens());

function data(items = WATCHING) {
  return continueData(items, { client, t: createTranslator('en') }).data;
}

describe('the continue widget', () => {
  it('offers three Home Screen and two Lock Screen sizes, named in every language', () => {
    const [widget] = BUNDLE.widgets;

    expect(Object.keys(widget?.families ?? {})).toEqual([
      'small',
      'medium',
      'large',
      'rectangular',
      'inline',
    ]);
    expect(widget?.gallery.name).toEqual({ en: 'Continue watching', fr: 'Reprendre' });
  });

  it('fails the build when no catalog holds its description', () => {
    const catalogs = { en: { 'widgets.continueName': 'Continue watching' } };

    expect(() => continueWidget(catalogs)).toThrow('widgets.continueDescription');
  });

  it('shows the newest title on the small widget and opens it in the player', () => {
    const onOpen = vi.fn();
    render(
      <WidgetPreview
        bundle={BUNDLE}
        kind="continue"
        family="small"
        data={data()}
        onOpen={onOpen}
      />,
    );

    fireEvent.click(screen.getByRole('link'));

    expect(screen.getByText('The Bear')).toBeTruthy();
    expect(screen.getByText('S2 · E7 · 23min left')).toBeTruthy();
    expect(onOpen).toHaveBeenCalledWith('kroma://player/ep_bear');
  });

  it('lists the newest title and three more on the large widget, each its own target', () => {
    render(<WidgetPreview bundle={BUNDLE} kind="continue" family="large" data={data()} />);

    expect(screen.getAllByRole('link')).toHaveLength(4);
    expect(screen.getAllByRole('progressbar')).toHaveLength(4);
    expect(screen.getByText('Blade Runner 2049')).toBeTruthy();
  });

  it('says there is nothing to resume when the list is empty', () => {
    render(<WidgetPreview bundle={BUNDLE} kind="continue" family="medium" data={data([])} />);

    expect(screen.getByText('Nothing to resume')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
