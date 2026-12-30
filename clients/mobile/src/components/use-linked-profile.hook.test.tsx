import { act, renderHook } from '@testing-library/react';
import { UserId } from '@kromatv/client/accounts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { holdLink, useHeldLink } from '#mobile/lib/links/held-link';
import type { MobileAccount } from '#mobile/lib/storage';
import { useLinkedProfile } from './use-linked-profile.hook';
import type { SignInForm } from './use-sign-in-form.hook';

type Step = Pick<SignInForm, 'phase' | 'busy'>;

const HOME = 'https://home.test';
const OTHER = 'https://other.test';
const FILM = `${HOME}/movies/m1`;
const GATE: Step = { phase: { kind: 'gate' }, busy: null };

const profile = (name: string, serverUrl: string): MobileAccount => ({
  serverUrl,
  accessToken: `${name}-access`,
  user: {
    id: UserId.parse(name),
    username: name,
    email: `${name}@kroma.tv`,
    permissions: [],
    hasPin: false,
  },
});
const MIA = profile('mia', HOME);
const LEO = profile('leo', HOME);
const ANA = profile('ana', OTHER);

const arrive = (page: string) => act(() => holdLink({ page: new URL(page), approved: false }));

const agreeAndArrive = (page: string) =>
  act(() => holdLink({ page: new URL(page), approved: true }));

function gate({ accounts = [MIA, ANA], step = GATE } = {}) {
  const enter = vi.fn();
  const known = {
    accounts,
    servers: accounts.map(({ serverUrl }) => ({ url: serverUrl, lastUsedAt: 0 })),
  };
  const { rerender } = renderHook((now: Step) => useLinkedProfile(known, now, enter), {
    initialProps: step,
  });
  return { enter, moveTo: rerender };
}

beforeEach(() => {
  act(() => holdLink(null));
});

describe('the profile a link leads to', () => {
  it('opens when it is the only one of this phone on that server', () => {
    const { enter } = gate();

    arrive(FILM);

    expect(enter).toHaveBeenCalledExactlyOnceWith(MIA);
  });

  it('opens for a link that came before the profiles were up', () => {
    agreeAndArrive(FILM);

    const { enter } = gate();

    expect(enter).toHaveBeenCalledExactlyOnceWith(MIA);
  });

  it('leaves the link for after the sign-in', () => {
    gate();

    agreeAndArrive(FILM);

    expect(renderHook(useHeldLink).result.current).toMatchObject({
      page: new URL(FILM),
      approved: true,
    });
  });

  it('opens once, so that whoever steps back can choose another', () => {
    const { enter, moveTo } = gate();
    arrive(FILM);

    moveTo({ phase: { kind: 'pin', account: MIA }, busy: null });
    moveTo({ ...GATE });

    expect(enter).toHaveBeenCalledOnce();
  });

  it('waits for the profile that is opening', () => {
    const { enter, moveTo } = gate({ step: { ...GATE, busy: 'leo' } });
    arrive(FILM);
    const early = enter.mock.calls.length;

    moveTo(GATE);

    expect(early).toBe(0);
    expect(enter).toHaveBeenCalledExactlyOnceWith(MIA);
  });
});

describe('the choice left to the person', () => {
  it.each([
    ['several profiles are on that server', [MIA, LEO], FILM],
    ['none is', [ANA], FILM],
    ['the link is an invitation', [MIA], `${HOME}/join?invite=i1`],
  ])('when %s', (_, accounts, page) => {
    const { enter } = gate({ accounts });

    arrive(page);

    expect(enter).not.toHaveBeenCalled();
  });

  it('while a password is asked', () => {
    const { enter } = gate({ step: { phase: { kind: 'form' }, busy: null } });

    arrive(FILM);

    expect(enter).not.toHaveBeenCalled();
  });
});
