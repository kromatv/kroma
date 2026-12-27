import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SignedOutLinks } from './signed-out-links.component';

const phone = vi.hoisted((): { status: string; segments: string[] } => ({
  status: 'signedOut',
  segments: ['sign-in'],
}));

vi.mock('expo-router', () => ({ useSegments: () => phone.segments }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ status: phone.status }) }));
vi.mock('./follow-links.component', () => ({
  FollowLinks: ({ signedInTo }: { signedInTo: string | null }) => (
    <p>{`follows links, signed in to ${signedInTo}`}</p>
  ),
}));

const follows = () => screen.queryByText('follows links, signed in to null') !== null;

it.each([
  { status: 'signedOut', segments: ['sign-in'], followed: true },
  { status: 'signedOut', segments: [], followed: false },
  { status: 'booting', segments: ['sign-in'], followed: false },
  { status: 'signedIn', segments: ['(app)'], followed: false },
])('follows links: $followed, when $status at $segments', ({ followed, ...now }) => {
  Object.assign(phone, now);

  render(<SignedOutLinks />);

  expect(follows()).toBe(followed);
});
