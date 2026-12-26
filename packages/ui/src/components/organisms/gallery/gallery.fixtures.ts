const PAGE = { width: 1600, height: 1000 };

function page(ground: string, accent: string): string {
  const rows = [260, 420, 580].map(
    (y) =>
      `<rect x="420" y="${y}" width="1080" height="120" rx="20" fill="#fff" fill-opacity=".08"/>`,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.width} ${PAGE.height}"><rect width="100%" height="100%" fill="${ground}"/><rect width="320" height="100%" fill="#fff" fill-opacity=".05"/><rect x="420" y="100" width="420" height="72" rx="16" fill="${accent}"/>${rows.join('')}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const PAGES = [
  { name: 'The lights of each room', src: page('#1B1524', '#F59E0B') },
  { name: 'Pairing a bridge', src: page('#10201C', '#34D399') },
  { name: 'What a film does to the lights', src: page('#141B2D', '#60A5FA') },
  { name: 'The history', src: page('#2A1420', '#F472B6') },
] as const;
