import { describe, expect, it } from 'vitest';
import { fakeIo } from './io.fixture';
import { createOwner } from './owner';

const SERVER = 'http://127.0.0.1:4040';

const notFound = () => new Response('', { status: 404 });
const refused = () => new Response('auth.firstRunLocalOnly\n', { status: 403 });
const broken = () => new Response('internal error', { status: 500 });

describe('createOwner', () => {
  it('registers the first account, then ends its setup with the token it was given', async () => {
    const { io, requests } = fakeIo();

    const owner = await createOwner(SERVER, io);

    expect(owner).toMatchObject({ username: 'dev', token: 'owner-token' });
    expect(requests.map((r) => [r.route, r.authorization])).toEqual([
      ['POST /api/auth/register', null],
      ['POST /api/admin/setup/end', 'Bearer owner-token'],
    ]);
    expect(JSON.parse(requests[0]?.body ?? '')).toEqual({
      email: 'dev@localhost',
      username: 'dev',
      password: owner.password,
    });
  });

  it('makes a new password of at least eight characters every time', async () => {
    const { io } = fakeIo();

    const [first, second] = await Promise.all([createOwner(SERVER, io), createOwner(SERVER, io)]);

    expect(first.password.length).toBeGreaterThanOrEqual(8);
    expect(first.password).not.toBe(second.password);
  });

  it('signs in on a server too old to have a setup to end', async () => {
    const { io } = fakeIo({ routes: { 'POST /api/admin/setup/end': notFound } });

    await expect(createOwner(SERVER, io)).resolves.toMatchObject({ token: 'owner-token' });
  });

  it('says why the server refused the account', async () => {
    const { io } = fakeIo({ routes: { 'POST /api/auth/register': refused } });

    await expect(createOwner(SERVER, io)).rejects.toThrow(
      'creating the owner failed (403): auth.firstRunLocalOnly',
    );
  });

  it('says why the setup could not end', async () => {
    const { io } = fakeIo({ routes: { 'POST /api/admin/setup/end': broken } });

    await expect(createOwner(SERVER, io)).rejects.toThrow('ending the setup failed (500)');
  });
});
