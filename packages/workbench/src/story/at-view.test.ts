import { describe, expect, it } from 'vitest';
import type { PlayFunction } from '../play/play-types';
import { demoAt, docsAt, playAt, sceneAt } from './at-view';
import { type Story, story } from './story';

const ownPlay: PlayFunction = () => undefined;
const scenePlay: PlayFunction = () => undefined;

const CHIP: Story = {
  ...story({
    name: 'Chip',
    group: 'Actions',
    render: () => null,
    play: ownPlay,
    scenes: [
      { name: 'A row', docs: 'Three of them.' },
      { name: 'Alone', play: scenePlay },
    ],
  }),
  demos: [{ name: 'Filters', docs: 'A filter bar.', render: () => null }],
};

describe('sceneAt and demoAt', () => {
  it('name the scene or the demo a view shows', () => {
    expect(sceneAt(CHIP, 'scene:1')?.name).toBe('Alone');
    expect(demoAt(CHIP, 'demo:0')?.name).toBe('Filters');
  });

  it('name nothing for any other view, or for one that is gone', () => {
    expect(sceneAt(CHIP, 'demo:0')).toBeUndefined();
    expect(demoAt(CHIP, 'scene:0')).toBeUndefined();
    expect(sceneAt(CHIP, 'preview')).toBeUndefined();
    expect(sceneAt(CHIP, 'scene:9')).toBeUndefined();
  });
});

describe('docsAt', () => {
  it('is what the scene or the demo on the stage says of itself', () => {
    expect(docsAt(CHIP, 'scene:0')).toBe('Three of them.');
    expect(docsAt(CHIP, 'demo:0')).toBe('A filter bar.');
  });

  it('is nothing for a view that is the story itself', () => {
    expect(docsAt(CHIP, 'preview')).toBeUndefined();
    expect(docsAt(CHIP, 'matrix')).toBeUndefined();
  });
});

describe('playAt', () => {
  it('runs the scene’s own script, and the story’s where it has none', () => {
    expect(playAt(CHIP, 'scene:1')).toBe(scenePlay);
    expect(playAt(CHIP, 'scene:0')).toBe(ownPlay);
  });

  it('runs the story’s script on its preview and its matrix', () => {
    expect(playAt(CHIP, 'preview')).toBe(ownPlay);
    expect(playAt(CHIP, 'matrix')).toBe(ownPlay);
  });

  it('runs nothing on a document or a demo', () => {
    expect(playAt(CHIP, 'docs')).toBeUndefined();
    expect(playAt(CHIP, 'demo:0')).toBeUndefined();
  });
});
