// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import type { FacePictureProps, RoomSession } from '@kromatv/core';
import { RoomCallContext } from '@kromatv/core/react';
import { FakeCall, heldRoom, startedSession } from '@kromatv/core/test';
import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { OwnFace } from '#app/features/together/room/own-face.component';
import { drawn, STAGED_MEMBERS, VIEWER } from '#app/features/together/room/room-chrome.fixture';

const running: RoomSession[] = [];

function Face({ picture, mirrored }: Readonly<FacePictureProps>) {
  return <span data-testid={`${picture.id}${mirrored ? ' mirrored' : ''}`} />;
}

function InCall({ call, session }: Readonly<{ call: FakeCall; session: RoomSession }>) {
  return (
    <RoomCallContext value={call}>
      <OwnFace session={session} viewer={VIEWER} size={88} />
    </RoomCallContext>
  );
}

const NO_FACES: { FacePicture?: typeof Face } = {};

async function showing({ FacePicture }: { FacePicture?: typeof Face } = { FacePicture: Face }) {
  const { session } = startedSession(heldRoom({ members: STAGED_MEMBERS }));
  running.push(session);
  const call = new FakeCall();
  drawn(<InCall call={call} session={session} />, { FacePicture });
  await act(() => call.show());
  return call;
}

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the viewer s own face beside a television', () => {
  it('shows as in a mirror while their camera is on, and nobody else s', async () => {
    const call = await showing();

    call.see(
      new Map([
        [VIEWER, { id: 'own' }],
        [UserId.parse('u-ana'), { id: 'ana' }],
      ]),
    );

    expect(screen.getByRole('img', { name: 'Max' })).toBeTruthy();
    expect(screen.getByTestId('own mirrored')).toBeTruthy();
    expect(screen.queryByTestId('ana')).toBeNull();
  });

  it('goes with the camera', async () => {
    const call = await showing();

    act(() => call.hide());

    expect(screen.queryByRole('img')).toBeNull();
  });

  it('is nothing on a shell that draws no faces', async () => {
    await showing(NO_FACES);

    expect(screen.queryByRole('img')).toBeNull();
  });
});
