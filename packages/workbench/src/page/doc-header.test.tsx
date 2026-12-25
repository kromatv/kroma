import { createStyleTestHost, onScreen } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DocHeader } from './doc-header.component';

const { render } = createStyleTestHost();

describe('DocHeader', () => {
  it('sets the overline, the title and the summary under them', () => {
    render(
      onScreen(
        <DocHeader overline="Guides" title="Making a theme" summary="Three tokens." compact />,
      ),
    );

    expect(screen.getByText('Guides')).toBeTruthy();
    expect(screen.getByText('Making a theme')).toBeTruthy();
    expect(screen.getByText('Three tokens.')).toBeTruthy();
  });

  it('writes no summary line where there is none to write', () => {
    render(onScreen(<DocHeader overline="Atoms" title="Button" compact={false} />));

    expect(screen.getByText('Button')).toBeTruthy();
    expect(screen.queryByText('Three tokens.')).toBeNull();
  });
});
