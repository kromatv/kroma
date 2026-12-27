import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '#mobile/lib/session';

type Opening = Pick<AuthSession, 'status' | 'serverUrl'>;

const phone = vi.hoisted((): { session: Opening | null } => ({ session: null }));

vi.mock('expo-router', () => ({ Redirect: ({ href }: { href: string }) => href }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => phone.session }));

const { default: Entry } = await import('../app/index');

function open(session: Opening) {
  phone.session = session;
  return render(<Entry />).container.textContent;
}

const HOME = 'https://home.test';

describe('opening the app', () => {
  it('shows nothing while the session is read', () => {
    expect(open({ status: 'booting', serverUrl: null })).toBe('');
  });

  it('lists the servers on a new phone', () => {
    expect(open({ status: 'signedOut', serverUrl: null })).toBe('/sign-in?phase=server');
  });

  it('asks who is watching when nobody is signed in', () => {
    expect(open({ status: 'signedOut', serverUrl: HOME })).toBe('/sign-in');
  });

  it('goes home on an open session', () => {
    expect(open({ status: 'signedIn', serverUrl: HOME })).toBe('/(app)/(tabs)');
  });
});
