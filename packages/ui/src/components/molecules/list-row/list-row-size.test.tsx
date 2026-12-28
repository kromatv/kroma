import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { SwitchFace } from '#ui/components/atoms/switch';
import { Text } from '#ui/components/atoms/text';
import { ChoiceList } from '#ui/components/molecules/choice-list';
import { type KitConfig, KitProvider } from '#ui/configure';
import { declared } from '#ui/testing';
import { useListRowHeight } from './list-row-height.hook';
import { rowHeight } from './list-row-variants';
import { ListRow } from './list-row.component';

const PHONE: KitConfig = { formFactor: 'phone', designWidth: 390 };
const COMPUTER: KitConfig = { formFactor: 'browser', designWidth: 1440 };
const NARROW_WINDOW: KitConfig = { formFactor: 'browser', designWidth: 390 };
const TELEVISION: KitConfig = { formFactor: 'tv', designWidth: 1920 };

function Height() {
  return <Text>{useListRowHeight()}</Text>;
}

function settings(size?: 'sm' | 'md') {
  return (
    <ListRow.Group size={size}>
      <ListRow.Root label="words" onPress={vi.fn()}>
        <ListRow.Label>Playback</ListRow.Label>
        <ListRow.Hint>Quality, subtitles</ListRow.Hint>
      </ListRow.Root>
      <ListRow.Root label="glyph" icon="settings" onPress={vi.fn()}>
        <ListRow.Label>Account</ListRow.Label>
      </ListRow.Root>
      <ListRow.Line>
        <ListRow.Label>Notifications</ListRow.Label>
        <ListRow.Trailing>
          <SwitchFace checked />
        </ListRow.Trailing>
      </ListRow.Line>
    </ListRow.Group>
  );
}

function inkOf(words: string): string | null {
  return declared(screen.getByText(words), 'fontSize');
}

function rowsOf(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('*')].filter((box) =>
    ['52px', '58px', '68px'].includes(declared(box, 'minHeight') ?? ''),
  );
}

function pressesOf(box: Element | null | undefined): string {
  return box ? getComputedStyle(box).pointerEvents : '';
}

function heights(container: HTMLElement): (string | null)[] {
  return rowsOf(container).map((row) => declared(row, 'minHeight'));
}

describe('the size of a list row', () => {
  it.each([
    { on: 'a phone', config: PHONE, height: '58px', label: '16px', hint: '14px' },
    { on: 'a computer', config: COMPUTER, height: '52px', label: '15px', hint: '13px' },
    { on: 'a narrow browser', config: NARROW_WINDOW, height: '58px', label: '16px', hint: '14px' },
    { on: 'a television', config: TELEVISION, height: '68px', label: '26px', hint: '23px' },
  ])('is one height and one pair of inks on $on', ({ config, height, label, hint }) => {
    const { container } = render(<KitProvider config={config}>{settings()}</KitProvider>);

    expect(heights(container)).toEqual([height, height, height]);
    expect(['Playback', 'Account', 'Notifications'].map(inkOf)).toEqual([label, label, label]);
    expect(inkOf('Quality, subtitles')).toBe(hint);
  });

  it('is never the small step on a phone, whoever asks for it', () => {
    const { container } = render(<KitProvider config={PHONE}>{settings('sm')}</KitProvider>);

    expect(heights(container)).toEqual(['58px', '58px', '58px']);
  });

  it('is a floor, so larger words still make a row taller', () => {
    const { container } = render(<KitProvider config={PHONE}>{settings()}</KitProvider>);

    expect(rowsOf(container).map((row) => declared(row, 'height'))).toEqual([null, null, null]);
  });

  it('is the one of a choice as well', () => {
    const { container } = render(
      <KitProvider config={PHONE}>
        <ChoiceList.Root label="Quality" value="best" onValueChange={vi.fn()}>
          <ChoiceList.Item value="best">
            <ChoiceList.Label>Best</ChoiceList.Label>
            <ChoiceList.Hint>As it was made</ChoiceList.Hint>
          </ChoiceList.Item>
        </ChoiceList.Root>
      </KitProvider>,
    );

    expect(heights(container)).toEqual(['58px']);
    expect([inkOf('Best'), inkOf('As it was made')]).toEqual(['16px', '14px']);
  });
});

describe('useListRowHeight', () => {
  it.each([
    { on: 'a phone', config: PHONE, height: '58' },
    { on: 'a computer', config: COMPUTER, height: '52' },
    { on: 'a television', config: TELEVISION, height: '68' },
  ])('is what a row measures on $on', ({ config, height }) => {
    const { container } = render(
      <KitProvider config={config}>
        <Height />
      </KitProvider>,
    );

    expect(container.textContent).toBe(height);
  });

  it('grows once the words of the reader no longer fit', () => {
    expect([1, 1.15, 2].map((scale) => rowHeight('md', scale))).toEqual([58, 58, 72]);
  });
});

describe('ListRow.Line', () => {
  it('leaves the press and the name to the control it holds', () => {
    render(
      <ListRow.Group>
        <ListRow.Line>
          <ListRow.Label>Notifications</ListRow.Label>
          <ListRow.Trailing>
            <SwitchFace checked />
          </ListRow.Trailing>
        </ListRow.Line>
      </ListRow.Group>,
    );

    expect(screen.queryByLabelText('Notifications')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('lets a press on its empty room through to what is under it', () => {
    const { container } = render(
      <ListRow.Line>
        <ListRow.Label>Notifications</ListRow.Label>
        <ListRow.Trailing>
          <SwitchFace checked />
        </ListRow.Trailing>
      </ListRow.Line>,
    );
    const words = screen.getByText('Notifications').parentElement;
    const [line] = rowsOf(container);

    expect([line, words?.parentElement, words].map(pressesOf)).toEqual(['none', 'none', 'none']);
  });

  it('puts what leads before the words and what trails after them', () => {
    const { container } = render(
      <ListRow.Line>
        <ListRow.Trailing>
          <ListRow.Hint>tail</ListRow.Hint>
        </ListRow.Trailing>
        <ListRow.Label>label</ListRow.Label>
        <ListRow.Leading>
          <Box>
            <ListRow.Hint>head</ListRow.Hint>
          </Box>
        </ListRow.Leading>
      </ListRow.Line>,
    );

    expect(container.textContent).toBe('headlabeltail');
  });
});
