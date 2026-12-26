import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { Banner } from './banner.component';

const RAMP = 'linear-gradient(135deg, #111111 0%, #222222 100%)';

describe('<Banner>', () => {
  it('heads the page with its title', () => {
    render(
      <Banner.Root ramp={RAMP}>
        <Banner.Title>Downloads</Banner.Title>
      </Banner.Root>,
    );

    expect(screen.getByRole('heading', { name: 'Downloads' })).toBeTruthy();
  });

  it('puts the mark before the words and the actions after them, wherever they are written', () => {
    const { container } = render(
      <Banner.Root ramp={RAMP}>
        <Banner.Actions>
          <Button label="Install" onPress={() => undefined} />
        </Banner.Actions>
        <Banner.Title>Downloads</Banner.Title>
        <Banner.Subtitle>One queue for everything.</Banner.Subtitle>
        <Banner.Media src={null} />
      </Banner.Root>,
    );

    expect(container.textContent).toBe('DownloadsOne queue for everything.Install');
  });
});
