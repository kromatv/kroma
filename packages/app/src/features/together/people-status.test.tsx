import { UserId } from '@kromatv/client/accounts';
import { I18nProvider } from '@kromatv/ui';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it } from 'vitest';
import { PeopleStatus } from '#app/features/together/people-status.component';

const ids = (count: number) => Array.from({ length: count }, (_, at) => UserId.parse(`u-${at}`));

const PEOPLE = ids(9).map((userId) => ({ userId, name: userId, avatarUrl: null }));

function said(props: Partial<ComponentProps<typeof PeopleStatus>>) {
  const { container } = render(
    <I18nProvider locale="en">
      <PeopleStatus people={PEOPLE} invite={[]} {...props} />
    </I18nProvider>,
  );
  return container.textContent;
}

describe('PeopleStatus', () => {
  it('says how many people may be invited while nobody is picked', () => {
    expect(said({})).toBe('Invite up to 7 people.');
  });

  it('counts the people already in the room out of the places left', () => {
    expect(said({ watching: 7 })).toBe('Invite 1 person.');
  });

  it('says that the one person picked will be invited', () => {
    expect(said({ invite: ids(1) })).toBe('1 person will be invited.');
  });

  it('says how many people will be invited', () => {
    expect(said({ invite: ids(3) })).toBe('3 people will be invited.');
  });

  it('says that the room is full', () => {
    expect(said({ invite: ids(7) })).toBe('The session is full.');
  });

  it('says what failed in place of the count', () => {
    expect(said({ invite: ids(3), failure: 'It failed.' })).toBe('It failed.');
  });

  it('says nothing where there is nobody to invite', () => {
    expect(said({ people: [] })).toBe('');
  });

  it('says nothing before the people are known', () => {
    expect(said({ people: undefined })).toBe('');
  });

  it('is read out as it changes', () => {
    said({});

    const line = screen.getByText('Invite up to 7 people.');

    expect(line.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
  });
});
