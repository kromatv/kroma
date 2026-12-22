import type { Evaluation } from './judgement-schemas';
import type { CustomFormat, QualityId, QualityProfile, RulesView } from './rules-schemas';

export function profile(over: Partial<QualityProfile> = {}): QualityProfile {
  return {
    id: 'default',
    name: 'Par defaut',
    tiers: [
      { name: null, qualities: ['remux-2160p'], allowed: true },
      { name: null, qualities: ['webdl-1080p', 'bluray-1080p'], allowed: true },
      { name: null, qualities: ['webdl-720p'], allowed: true },
    ],
    cutoff: 'webdl-1080p',
    upgradesAllowed: true,
    formatScores: { hevc: 400 },
    minFormatScore: 0,
    upgradeUntilScore: 0,
    minUpgradeIncrement: 1,
    mustContain: [],
    mustNotContain: [],
    minSeeders: 0,
    addBeside: false,
    preferredProtocol: '',
    ...over,
  };
}

export function evaluation(quality: QualityId, rank: number | null, score = 0): Evaluation {
  return { quality, qualityRank: rank, formats: [], formatScore: score, revision: 1 };
}

const QUALITIES: QualityId[] = ['bluray-2160p', 'webdl-1080p', 'unknown'];

/** The rules of a server with one profile and no format, unless `over` says
 *  otherwise. */
export function rules(over: Partial<RulesView> = {}): RulesView {
  return {
    profiles: [profile()],
    defaultProfile: 'default',
    formats: [],
    sizes: { movie: [], episode: [], movieRuntime: 120, episodeRuntime: 45 },
    qualities: QUALITIES,
    ...over,
  };
}

/** A custom format matching a release title on `VFF`, unless `over` says
 *  otherwise. */
export function customFormat(over: Partial<CustomFormat> = {}): CustomFormat {
  return {
    id: 'vff',
    name: 'VFF',
    conditions: [{ type: 'releaseTitle', pattern: 'VFF', negate: false, required: false }],
    ...over,
  };
}
