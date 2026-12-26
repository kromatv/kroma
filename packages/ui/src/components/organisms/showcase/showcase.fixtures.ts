function drawn(from: string, to: string, glyph: string): string {
  const ramp = `<linearGradient id="g" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
  const mark = `<path d="${glyph}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${ramp}</defs><rect width="64" height="64" fill="url(#g)"/>${mark}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const APPS = [
  {
    name: 'Subtitles',
    category: 'Playback',
    tagline: 'Subtitles for any film, written from its own sound.',
    author: 'KROMA',
    icon: drawn('#7C3AED', '#DB2777', 'M16 24h32M16 34h20M16 44h26'),
    ramp: 'linear-gradient(135deg, #5B21B6 0%, #9D174D 100%)',
  },
  {
    name: 'Downloads',
    category: 'Downloads',
    tagline: 'One queue for everything on its way.',
    author: 'KROMA',
    icon: drawn('#2563EB', '#06B6D4', 'M32 14v26M20 30l12 12 12-12M16 50h32'),
    ramp: 'linear-gradient(135deg, #1D4ED8 0%, #155E75 100%)',
  },
  {
    name: 'Lights',
    category: 'Devices',
    tagline: 'The room dims when the film starts.',
    author: 'KROMA',
    icon: drawn('#D97706', '#DC2626', 'M32 14a13 13 0 0 1 6 24v6H26v-6a13 13 0 0 1 6-24zM27 51h10'),
    ramp: 'linear-gradient(135deg, #92400E 0%, #991B1B 100%)',
  },
] as const;
