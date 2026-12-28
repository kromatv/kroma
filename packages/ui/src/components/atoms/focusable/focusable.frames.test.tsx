import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Toggle } from '#ui/components/atoms/toggle';
import { declared, onScreen, wearsRing } from '#ui/testing';

const control = () => screen.getByLabelText('Lit');
const edge = () => declared(control(), 'borderTopColor');

const LIT = [
  ['button', (focus: boolean) => <Button variant="outline" active label="Lit" autoFocus={focus} />],
  [
    'icon button',
    (focus: boolean) => <IconButton icon="heart" active label="Lit" autoFocus={focus} />,
  ],
  [
    'toggle',
    (focus: boolean) => (
      <Toggle variant="outline" defaultPressed autoFocus={focus}>
        Lit
      </Toggle>
    ),
  ],
] as const;

describe('a control that is on', () => {
  it.each(LIT)('has an edge at rest and only the ring under the focus: %s', (_name, drawn) => {
    const { unmount } = render(onScreen(drawn(false)));
    const rest = edge();
    unmount();
    render(onScreen(drawn(true)));

    expect(rest).not.toBe(edge());
    expect(edge()).toMatch(/^(transparent|rgba\(0, 0, 0, 0(\.0+)?\))$/);
    expect(wearsRing(control())).toBe(true);
  });
});
