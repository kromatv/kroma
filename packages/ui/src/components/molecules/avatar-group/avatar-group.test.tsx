// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Avatar } from '#ui/components/atoms/avatar';
import { Box } from '#ui/components/atoms/box';
import { AvatarGroup } from './avatar-group.component';

afterEach(cleanup);

const team = (size?: number) =>
  render(
    <AvatarGroup.Root label="Team" size={size}>
      <Avatar name="shadcn" />
      <Avatar name="maxleiter" />
      <Avatar name="evilrabbit" size={64} />
      <AvatarGroup.Ellipsis>+3</AvatarGroup.Ellipsis>
    </AvatarGroup.Root>,
  );

const rings = () => [...screen.getByRole('group', { name: 'Team' }).children];

const member = (index: number) => rings()[index]?.firstElementChild ?? document.body;

const css = (node: Element) => getComputedStyle(node);

describe('AvatarGroup', () => {
  it('names the group to assistive tech', () => {
    team();

    expect(screen.getByRole('group', { name: 'Team' })).toBeTruthy();
  });

  it('hands every member its diameter, and a member that states its own keeps it', () => {
    team(32);

    expect(css(member(1)).width).toBe('32px');
    expect(css(member(2)).width).toBe('64px');
  });

  it('draws the count at the same diameter as the members', () => {
    team(32);

    expect(css(member(3)).width).toBe('32px');
    expect(screen.getByText('+3')).toBeTruthy();
  });

  it('overlaps every member after the first by a quarter of its diameter', () => {
    team(32);

    const [first, second] = rings();
    expect(css(first ?? document.body).marginLeft).not.toBe('-8px');
    expect(css(second ?? document.body).marginLeft).toBe('-8px');
  });

  it('draws a glyph in place of the count', () => {
    const { container } = render(
      <AvatarGroup.Root label="Team">
        <Avatar name="shadcn" />
        <AvatarGroup.Ellipsis icon="plus" />
      </AvatarGroup.Root>,
    );

    expect(container.querySelector('.tabler-icon-plus')).toBeTruthy();
  });

  it('draws its members as discs', () => {
    render(
      <Box>
        <AvatarGroup.Root label="Team">
          <Avatar name="shadcn" />
        </AvatarGroup.Root>
        <Box accessibilityLabel="Alone">
          <Avatar name="shadcn" size={40} circle />
        </Box>
      </Box>,
    );

    const alone = screen.getByLabelText('Alone').firstElementChild ?? document.body;
    expect(css(member(0)).borderTopLeftRadius).toBe(css(alone).borderTopLeftRadius);
  });

  it('rings its members in the colour it sits on', () => {
    render(
      <Box>
        <AvatarGroup.Root label="Team">
          <Avatar name="shadcn" />
        </AvatarGroup.Root>
        <AvatarGroup.Root label="On white" ring="white">
          <Avatar name="shadcn" />
        </AvatarGroup.Root>
      </Box>,
    );

    const onWhite =
      screen.getByRole('group', { name: 'On white' }).firstElementChild ?? document.body;
    expect(css(onWhite).backgroundColor).toBe('rgb(255, 255, 255)');
    expect(css(rings()[0] ?? document.body).backgroundColor).not.toBe('rgb(255, 255, 255)');
  });

  it('sits where its parent aligns it', () => {
    render(
      <Box row align="center" h={44}>
        <AvatarGroup.Root label="Team" size={28}>
          <Avatar name="shadcn" />
        </AvatarGroup.Root>
      </Box>,
    );

    expect(css(screen.getByRole('group', { name: 'Team' })).alignSelf).not.toBe('flex-start');
  });
});
