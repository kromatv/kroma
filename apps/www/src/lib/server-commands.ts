const IMAGE = 'ghcr.io/kromatv/kroma';

/** The named data volume persists the library; the user customizes the host media path. */
export function dockerCommand(tag: string): string {
  return [
    'docker run -d',
    '  --name kroma',
    '  --restart unless-stopped',
    '  -p 4040:4040',
    '  -e KROMA_MEDIA_DIRS=/media',
    '  -v kroma-data:/data',
    '  -v /path/to/media:/media',
    `  ${IMAGE}:${tag}`,
  ].join(' \\\n');
}

/** The same server as a file for Docker Compose. */
export function composeFile(tag: string): string {
  return [
    'services:',
    '  kroma:',
    `    image: ${IMAGE}:${tag}`,
    '    restart: unless-stopped',
    '    ports:',
    '      - "4040:4040"',
    '    environment:',
    '      # Library roots INSIDE the container (must match the bind-mount below).',
    '      KROMA_MEDIA_DIRS: /media',
    '    volumes:',
    '      - kroma-data:/data',
    '      - /path/to/media:/media',
    'volumes:',
    '  kroma-data:',
  ].join('\n');
}

/** The server built from a copy of the repository. */
export function cargoCommand(): string {
  return `# Rust ≥ 1.101 + ffprobe. From the repo:
cd server
KROMA_MEDIA_DIRS=/mnt/media cargo run --release`;
}
