import { describe, expect, it } from 'vitest';
import { cargoCommand, composeFile, dockerCommand } from './server-commands';

const TAGS = ['latest', '0.1.40'];

describe('dockerCommand', () => {
  it.each(TAGS)('starts the image %s, keeps its data and shows it the films', (tag) => {
    const lines = dockerCommand(tag).split('\n');

    const command = lines.map((line) => line.replace(/ \\$/, '')).join('');

    expect(lines.slice(0, -1).every((line) => line.endsWith(' \\'))).toBe(true);
    expect(command).toContain('--restart unless-stopped');
    expect(command).toContain('-p 4040:4040');
    expect(command).toContain('-e KROMA_MEDIA_DIRS=/media');
    expect(command).toContain('-v kroma-data:/data');
    expect(command).toContain('-v /path/to/media:/media');
    expect(command.endsWith(` ghcr.io/kromatv/kroma:${tag}`)).toBe(true);
  });
});

describe('composeFile', () => {
  it.each(TAGS)('says the same as the command, for the image %s', (tag) => {
    const lines = composeFile(tag)
      .split('\n')
      .map((line) => line.trim());

    expect(lines).toEqual(
      expect.arrayContaining([
        `image: ghcr.io/kromatv/kroma:${tag}`,
        'restart: unless-stopped',
        '- "4040:4040"',
        'KROMA_MEDIA_DIRS: /media',
        '- kroma-data:/data',
        '- /path/to/media:/media',
      ]),
    );
  });
});

describe('cargoCommand', () => {
  it('starts the server from its source', () => {
    expect(cargoCommand()).toContain('cargo run --release');
  });
});
