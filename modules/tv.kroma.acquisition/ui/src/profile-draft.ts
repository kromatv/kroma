import type { CustomFormat, QualityId, QualityProfile } from './rules-schemas';

/** Every quality the profile allows, best first. */
export function allowedQualities(profile: QualityProfile): QualityId[] {
  return profile.tiers.filter((tier) => tier.allowed).flatMap((tier) => tier.qualities);
}

/** Swaps a tier with its neighbour, or returns the profile untouched when it is
 *  already at the end it is moving towards. */
export function moveTier(profile: QualityProfile, index: number, delta: number): QualityProfile {
  const to = index + delta;
  const moved = profile.tiers[index];
  const neighbour = profile.tiers[to];
  if (!moved || !neighbour) {
    return profile;
  }
  const tiers = [...profile.tiers];
  tiers[index] = neighbour;
  tiers[to] = moved;
  return withCutoffAllowed({ ...profile, tiers });
}

export function setTierAllowed(
  profile: QualityProfile,
  index: number,
  allowed: boolean,
): QualityProfile {
  const tiers = profile.tiers.map((tier, at) => (at === index ? { ...tier, allowed } : tier));
  return withCutoffAllowed({ ...profile, tiers });
}

function withCutoffAllowed(profile: QualityProfile): QualityProfile {
  const allowed = allowedQualities(profile);
  const [best] = allowed;
  if (!best || allowed.includes(profile.cutoff)) {
    return profile;
  }
  return { ...profile, cutoff: best };
}

/** What the profile gives a format, zero for one it does not name. */
export function scoreOf(profile: QualityProfile, formatId: string): number {
  return profile.formatScores[formatId] ?? 0;
}

export function bestFormatFirst(
  profile: QualityProfile,
  formats: readonly CustomFormat[],
): CustomFormat[] {
  return [...formats].sort((a, b) => scoreOf(profile, b.id) - scoreOf(profile, a.id));
}

/** A score of zero is the absence of a score, so it leaves the map rather than
 *  being stored: the server reads a format it does not name as zero. */
export function setFormatScore(
  profile: QualityProfile,
  formatId: string,
  score: number,
): QualityProfile {
  const formatScores = { ...profile.formatScores };
  if (score === 0) {
    delete formatScores[formatId];
  } else {
    formatScores[formatId] = score;
  }
  return { ...profile, formatScores };
}

export function copyOfProfile(
  source: QualityProfile,
  name: string,
  taken: readonly string[],
): QualityProfile {
  return {
    ...source,
    id: freeId(name, taken),
    name,
    tiers: source.tiers.map((tier) => ({ ...tier, qualities: [...tier.qualities] })),
    formatScores: { ...source.formatScores },
    mustContain: [...source.mustContain],
    mustNotContain: [...source.mustNotContain],
  };
}

/** A slug of `name` that none of `taken` holds yet. */
export function freeId(name: string, taken: readonly string[]): string {
  const slug =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'profile';
  const numbered = (suffix: number): string => {
    const id = `${slug}-${suffix}`;
    return taken.includes(id) ? numbered(suffix + 1) : id;
  };
  return taken.includes(slug) ? numbered(2) : slug;
}

const PATTERN = /^\/.*\/$/;

/** The terms of a text, one a line or between commas. A line between slashes is
 *  one regular expression, commas included. */
export function termsOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .flatMap((line) => (PATTERN.test(line) ? [line] : line.split(',')))
    .map((term) => term.trim())
    .filter((term) => term.length > 0);
}

export function termsText(terms: readonly string[]): string {
  return terms.join('\n');
}
