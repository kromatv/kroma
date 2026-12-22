import { useEffect, useMemo, useState } from 'react';
import { useAcquisitionApi } from './api.hook';
import type { MatchedFormat, RulesTestView } from './judgement-schemas';
import { allowedQualities, scoreOf } from './profile-draft';
import type { QualityId, QualityProfile } from './rules-schemas';

const SAMPLE_NAMES: readonly string[] = [
  'Serie.S01E01.MULTi.VFF.1080p.WEB-DL.x264-GRP',
  'Serie.S01E01.MULTi.VFQ.1080p.WEB-DL.x265-GRP',
  'Serie.S01E01.MULTi.1080p.BluRay.x265-GRP',
  'Serie.S01E01.VOSTFR.2160p.WEB-DL.x265-GRP',
  'Serie.S01E01.1080p.WEB-DL.x264-GRP',
];

const DEBOUNCE_MS = 400;

interface Sample {
  name: string;
  quality: QualityId;
  formats: readonly MatchedFormat[];
}

export interface RankedSample {
  name: string;
  quality: QualityId;
  score: number;
  rank: number | null;
}

export interface RankingPreview {
  busy: boolean;
  failed: boolean;
  rows: readonly RankedSample[];
}

export function useRankingPreview(profile: QualityProfile): RankingPreview {
  const { samples, failed } = useSamples();
  const rows = useMemo(() => (samples ? rank(samples, profile) : []), [samples, profile]);
  return { busy: samples === null && !failed, failed, rows };
}

function useSamples() {
  const acquisition = useAcquisitionApi();
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const whileLive = (act: () => void) => (live ? act() : undefined);
    const timer = setTimeout(() => {
      Promise.all(
        SAMPLE_NAMES.map(async (name) => sampleOf(name, await acquisition.testRules(name, 'en'))),
      )
        .then((tried) => whileLive(() => setSamples(tried)))
        .catch(() => whileLive(() => setFailed(true)));
    }, DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [acquisition]);

  return { samples, failed };
}

function sampleOf(name: string, { profiles }: RulesTestView): Sample {
  const evaluation = profiles[0]?.evaluation;
  return {
    name,
    quality: evaluation?.quality ?? 'unknown',
    formats: evaluation?.formats ?? [],
  };
}

function rank(samples: readonly Sample[], profile: QualityProfile): RankedSample[] {
  const ladder = allowedQualities(profile);
  const placed = ({ name, quality, formats }: Sample): RankedSample => {
    const at = ladder.indexOf(quality);
    return {
      name,
      quality,
      score: formats.reduce((sum, { id }) => sum + scoreOf(profile, id), 0),
      rank: at === -1 ? null : at,
    };
  };
  return samples.map(placed).sort(better);
}

function better(a: RankedSample, b: RankedSample): number {
  if (a.rank === null || b.rank === null) {
    return Number(a.rank === null) - Number(b.rank === null);
  }
  return a.rank - b.rank || b.score - a.score;
}
