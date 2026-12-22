// @vitest-environment jsdom
import type { CallPicture } from '@kromatv/core';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted((): { CutFace: ((props: object) => ReactNode) | null } => ({
  CutFace: null,
}));

vi.mock('../../../modules/room-call', () => ({
  get CutFace() {
    return phone.CutFace;
  },
  THIS_PHONE: -1,
}));

const Drawn = (props: object) => <output>{JSON.stringify(props)}</output>;

vi.mock('@livekit/react-native-webrtc', () => ({ RTCView: Drawn }));

const { PhoneFacePicture } = await import('#mobile/lib/call/phone-face-picture.component');
const { PhoneFace } = await import('#mobile/lib/call/phone-face.component');
const { PhonePicture } = await import('#mobile/lib/call/phone-picture');

const STREAM = { id: 'a stream', toURL: () => 'stream-url' };

function face(track: object): CallPicture {
  return Reflect.construct(PhonePicture, [track, STREAM]);
}

function drawn(picture: CallPicture, { mirrored } = { mirrored: false }) {
  render(<PhoneFace picture={picture} mirrored={mirrored} />);
  const props = screen.queryByRole('status')?.textContent;
  return props ? JSON.parse(props) : null;
}

afterEach(() => {
  cleanup();
  phone.CutFace = null;
});

describe('a face on an iPhone', () => {
  it('fills its box, turned around as a mirror does for the person themselves', () => {
    const props = drawn(face({ id: 'front' }), { mirrored: true });

    expect(props).toMatchObject({ streamURL: 'stream-url', objectFit: 'cover', mirror: true });
  });

  it('is nothing for a picture the phone did not make', () => {
    expect(drawn({ id: 'elsewhere' })).toBeNull();
  });
});

describe('a face on Android', () => {
  it('names the connection that brings someone else s', () => {
    phone.CutFace = Drawn;

    const props = drawn(face({ id: 'theirs', remote: true, _peerConnectionId: 7 }));

    expect(props).toMatchObject({ track: { id: 'theirs', peer: 7 }, mirrored: false });
  });

  it('names this phone for the person s own', () => {
    phone.CutFace = Drawn;

    const props = drawn(face({ id: 'mine', remote: false, _peerConnectionId: -1 }), {
      mirrored: true,
    });

    expect(props).toMatchObject({ track: { id: 'mine', peer: -1 }, mirrored: true });
  });
});

describe('the face the app draws', () => {
  it('is loaded with the first one', () => {
    expect(PhoneFacePicture).toBeTypeOf('function');
  });
});
