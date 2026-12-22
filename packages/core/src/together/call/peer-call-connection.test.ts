import { describe, expect, it, vi } from 'vitest';
import { FakeCamera, FakeVoice } from './call.fixture';
import type { CallPicture, CallSending } from './call-media';
import { FakePeer, type FakeTrackKind, FakeTransceiver } from './peer.fixture';
import { PeerCallConnection } from './peer-call-connection';

const PATH = {
  candidate: 'candidate:1 1 udp 1 192.0.2.1 5000 typ host',
  sdpMid: '0',
  sdpMLineIndex: 0,
};
const VOICE = { kind: 'audio', enabled: true };
const FACE = { kind: 'video', enabled: true };
const NOTHING: CallSending = { voice: null, camera: null };
const BOTH: CallSending = { voice: new FakeVoice(), camera: new FakeCamera() };

class TestConnection extends PeerCallConnection<FakeTrackKind, FakePeer> {
  readonly played: FakeTrackKind[] = [];

  protected trackOf(sent: CallSending['voice' | 'camera']): FakeTrackKind | null {
    if (!sent) {
      return null;
    }
    return 'level' in sent ? VOICE : FACE;
  }

  protected play(track: FakeTrackKind): void {
    this.played.push(track);
  }

  protected picture(track: FakeTrackKind): CallPicture {
    return { id: `picture of ${track.kind}` };
  }
}

function connected() {
  const peer = new FakePeer();
  const connection = new TestConnection(peer);
  const events = { path: vi.fn(), state: vi.fn(), face: vi.fn() };
  connection.on(events);
  return { peer, connection, events };
}

async function answered(sending: CallSending = BOTH) {
  const setup = connected();
  const answer = await setup.connection.answer('v=0 offer', sending);
  return { ...setup, answer };
}

describe('the listening side', () => {
  it('asks for a voice and a face, and sends neither', async () => {
    const { connection, peer } = connected();

    const sdp = await connection.offer({ face: true });

    expect(sdp).toBe('v=0 offer');
    expect(peer.asking).toEqual([
      ['audio', { direction: 'recvonly' }],
      ['video', { direction: 'recvonly' }],
    ]);
    expect(peer.setLocalDescription).toHaveBeenCalledWith({ type: 'offer', sdp: 'v=0 offer' });
  });

  it('asks for a voice alone where the faces show elsewhere', async () => {
    const { connection, peer } = connected();

    await connection.offer({ face: false });

    expect(peer.asking).toEqual([['audio', { direction: 'recvonly' }]]);
  });

  it('keeps the voice silent until told to play it, before it comes and after', () => {
    const { connection, peer } = connected();
    const voice = { kind: 'audio', enabled: true };

    connection.voice({ aloud: false });
    peer.fire('track', { track: voice });
    const before = voice.enabled;
    connection.voice({ aloud: true });

    expect(before).toBe(false);
    expect(voice.enabled).toBe(true);
  });

  it('takes the answer of the talker', async () => {
    const { connection, peer } = connected();

    await connection.accept('v=0 back');

    expect(peer.setRemoteDescription).toHaveBeenCalledWith({ type: 'answer', sdp: 'v=0 back' });
  });

  it('plays the voice and shows the face it brings', () => {
    const { connection, peer, events } = connected();

    peer.fire('track', { track: VOICE });
    peer.fire('track', { track: FACE });
    peer.fire('track', { track: null });

    expect(connection.played).toEqual([VOICE]);
    expect(events.face.mock.calls).toEqual([[{ id: 'picture of video' }]]);
  });
});

describe('the talking side', () => {
  it('answers with what it sends, and takes nothing', async () => {
    const { peer, answer } = await answered();

    expect(answer).toBe('v=0 answer');
    expect(peer.transceivers.map(({ direction }) => direction)).toEqual(['sendonly', 'sendonly']);
    expect(peer.sends('audio').track).toBe(VOICE);
    expect(peer.sends('video').track).toBe(FACE);
    expect(peer.setLocalDescription).toHaveBeenCalledWith({ type: 'answer', sdp: 'v=0 answer' });
  });

  it('names the voice and the face as one stream', async () => {
    const { connection, peer } = connected();
    peer.answer = 'a=msid:- one\r\na=msid:- two\r\n';

    const sdp = await connection.answer('v=0 offer', BOTH);

    expect(sdp).toBe('a=msid:call one\r\na=msid:call two\r\n');
  });

  it('starts the picture at its best', async () => {
    const { connection, peer } = connected();

    await connection.answer('a=rtpmap:96 VP8/90000\r\n', BOTH);

    expect(peer.setRemoteDescription).toHaveBeenCalledWith({
      type: 'offer',
      sdp: 'a=rtpmap:96 VP8/90000\r\na=fmtp:96 x-google-start-bitrate=600\r\n',
    });
  });

  it('turns a face on and a voice off with no new setup', async () => {
    const { connection, peer } = await answered({ ...BOTH, camera: null });
    const before = peer.sends('video').track;

    await connection.send({ ...BOTH, voice: null });

    expect(before).toBeNull();
    expect(peer.sends('audio').track).toBeNull();
    expect(peer.sends('video').track).toBe(FACE);
    expect(peer.setLocalDescription).toHaveBeenCalledOnce();
  });

  it('sends the voice alone to a listener that asked for no face', async () => {
    const { connection, peer } = connected();
    peer.asked = ['audio'];

    await connection.answer('v=0 offer', BOTH);
    await connection.limit(600_000);

    expect(peer.sends('audio').track).toBe(VOICE);
  });

  it('sends the face alone to a listener that asked for no voice', async () => {
    const { connection, peer } = connected();
    peer.asked = ['video'];

    await connection.answer('v=0 offer', BOTH);

    expect(peer.sends('video').track).toBe(FACE);
  });

  it('passes over what the listener asked for and named no track of', async () => {
    const { connection, peer } = connected();
    const unnamed = Object.assign(new FakeTransceiver('audio'), { receiver: { track: null } });
    peer.asked = ['audio'];
    peer.transceivers.push(unnamed);

    await connection.answer('v=0 offer', BOTH);

    expect(unnamed.sender.track).toBeNull();
  });

  it('keeps the face under the bits it was given', async () => {
    const { connection, peer } = await answered();

    await connection.limit(300_000);

    expect(peer.sends('video').parameters.encodings).toEqual([
      { maxBitrate: 300_000, maxFramerate: 30 },
    ]);
    expect(peer.sends('audio').parameters.encodings).toEqual([{}]);
  });

  it('answers a listener while it sends nothing yet', async () => {
    const { peer } = await answered(NOTHING);

    expect(peer.sends('audio').track).toBeNull();
    expect(peer.sends('video').track).toBeNull();
  });
});

describe('its way to the other side', () => {
  it('tries each path the other side found', async () => {
    const { connection, peer } = connected();

    await connection.path(PATH);

    expect(peer.addIceCandidate).toHaveBeenCalledWith(PATH);
  });

  it('passes on each path it finds, and the end of them', () => {
    const { peer, events } = connected();

    peer.fire('icecandidate', { candidate: { ...PATH, usernameFragment: 'u1', extra: 1 } });
    peer.fire('icecandidate', { candidate: null });

    expect(events.path.mock.calls).toEqual([[{ ...PATH, usernameFragment: 'u1' }], [null]]);
  });

  it.each([
    ['connected', [['up']]],
    ['disconnected', [['broken']]],
    ['failed', [['failed']]],
    ['connecting', []],
  ])('says where it stands once it is %s', (connectionState, said) => {
    const { peer, events } = connected();
    peer.connectionState = connectionState;

    peer.fire('connectionstatechange');

    expect(events.state.mock.calls).toEqual(said);
  });

  it('closes the peer connection', () => {
    const { connection, peer } = connected();

    connection.close();

    expect(peer.closed).toBe(true);
  });
});
