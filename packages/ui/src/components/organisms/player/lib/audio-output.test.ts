// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { fakeContext, stubAudio, stubAudioContext } from './audio.fixture';
import { createAudioOutput, hasAudioContext } from './audio-output';

describe('createAudioOutput', () => {
  it('opens nothing where there is no Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);

    expect(hasAudioContext()).toBe(false);
    expect(createAudioOutput().open()).toBeNull();
  });

  it('opens one context and hands it out again', () => {
    const { ctx } = stubAudio();
    const output = createAudioOutput();

    expect(output.open()).toBe(ctx);
    expect(output.open()).toBe(ctx);
  });

  it.each([
    [2, 2],
    [6, 6],
    [8, 6],
  ])('plays to as many of %i speakers as a film has channels for', (speakers, played) => {
    const { ctx } = stubAudio();
    ctx.destination = { maxChannelCount: speakers, channelCount: 2 };

    createAudioOutput().open();

    expect(ctx.destination).toEqual({ maxChannelCount: speakers, channelCount: played });
  });

  it('wakes a context the browser opened suspended', () => {
    const { ctx } = stubAudio('suspended');

    createAudioOutput().open();

    expect(ctx.resume).toHaveBeenCalledOnce();
  });

  it.each(['pointerdown', 'keydown'])('wakes a suspended context on %s', (gesture) => {
    const { ctx } = stubAudio();
    const output = createAudioOutput();
    output.open();
    ctx.state = 'suspended';

    document.dispatchEvent(new Event(gesture));
    output.close();
    document.dispatchEvent(new Event(gesture));

    expect(ctx.resume).toHaveBeenCalledOnce();
  });

  it('hears a gesture the page kept for itself', () => {
    const { ctx } = stubAudio('suspended');
    createAudioOutput().open();
    const button = document.body.appendChild(document.createElement('button'));
    button.addEventListener('keydown', (e) => e.stopPropagation());
    button.addEventListener('pointerdown', (e) => e.stopPropagation());

    button.dispatchEvent(new Event('keydown', { bubbles: true }));
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    button.remove();

    expect(ctx.resume).toHaveBeenCalledTimes(3);
  });

  it.each(['pointerdown', 'keydown'])('listens once for %s after it opened again', (gesture) => {
    const [first, second] = [fakeContext(), fakeContext()];
    stubAudioContext(first.ctx, second.ctx);
    const output = createAudioOutput();
    output.open();
    output.close();
    output.open();
    second.ctx.state = 'suspended';

    document.dispatchEvent(new Event(gesture));

    expect(second.ctx.resume).toHaveBeenCalledOnce();
  });

  it('leaves nothing listening on the page once it closed', () => {
    stubAudio();
    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');
    const output = createAudioOutput();

    output.open();
    output.close();

    expect(added).toHaveBeenCalledTimes(2);
    expect(removed.mock.calls).toEqual(added.mock.calls);
  });

  it('opens and closes where there is no page to listen to', () => {
    const { ctx } = stubAudio();
    vi.stubGlobal('document', undefined);
    const output = createAudioOutput();

    expect(output.open()).toBe(ctx);
    expect(output.close()).toBe(ctx);
  });

  it('leaves a context that plays alone', () => {
    const { ctx } = stubAudio();

    createAudioOutput().open();
    document.dispatchEvent(new Event('keydown'));

    expect(ctx.resume).not.toHaveBeenCalled();
  });

  it('says what it closed, and survives a context that will not close', () => {
    const { ctx } = stubAudio();
    ctx.close.mockRejectedValue(new Error('already closed'));
    const output = createAudioOutput();
    output.open();

    expect(output.close()).toBe(ctx);
    expect(output.close()).toBeNull();
  });
});
