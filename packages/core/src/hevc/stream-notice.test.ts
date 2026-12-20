import { describe, expect, it } from 'vitest';
import { makeItem, track, UNPROBED } from './directplay.fixture';
import { MSE_CAPS } from './runtime-caps';
import { streamNotice } from './stream-notice';

describe('streamNotice', () => {
  it('says nothing about a direct play, because silence is how a viewer knows', () => {
    const item = makeItem({ audio: [track({ index: 0 })] });

    expect(streamNotice(item, 'direct', MSE_CAPS)).toBeNull();
    expect(streamNotice(item, 'direct')).toBeNull();
  });

  it('calls a remux repackaged, without implying the picture changed', () => {
    const item = makeItem({ container: 'mkv', audio: [track({ index: 0, codec: 'ac3' })] });

    expect(streamNotice(item, 'remux', MSE_CAPS)).toEqual({
      messageKey: 'player.repackaged',
    });
  });

  it('names the codec the browser could not keep', () => {
    const item = makeItem({ audio: [track({ index: 0, codec: 'truehd', channels: 8 })] });

    expect(streamNotice(item, 'transcode', MSE_CAPS)).toEqual({
      messageKey: 'player.audioAdjusted',
      messageVars: { codec: 'TRUEHD' },
    });
  });

  it('names a codec the variant could copy but this browser cannot decode', () => {
    const item = makeItem({ audio: [track({ index: 0, codec: 'eac3', channels: 6 })] });

    expect(streamNotice(item, 'transcode', MSE_CAPS)?.messageVars).toEqual({ codec: 'EAC3' });
  });

  it('stays silent when every track is kept as it is', () => {
    const item = makeItem({ audio: [track({ index: 0, codec: 'aac' })] });

    expect(streamNotice(item, 'transcode', MSE_CAPS)).toBeNull();
  });

  it('names the first track that forced the re-encode, not the first track', () => {
    const item = makeItem({
      audio: [track({ index: 0, codec: 'aac' }), track({ index: 1, codec: 'dts' })],
    });

    expect(streamNotice(item, 'transcode', MSE_CAPS)?.messageVars).toEqual({ codec: 'DTS' });
  });

  it('stays silent on a re-encode it cannot describe', () => {
    expect(streamNotice(UNPROBED, 'transcode', MSE_CAPS)).toBeNull();
  });
});
