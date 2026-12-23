import type { AudioFilterMode } from '../types';

/** The nodes between a `<video>` and the speakers. */
export interface Graph {
  source: MediaElementAudioSourceNode;
  comp: DynamicsCompressorNode;
  gain: GainNode;
  boost: GainNode;
  limiter: DynamicsCompressorNode;
}

/** What a graph plays through: the filter, and the gain on top of the element's own
 *  volume. */
export interface Tone {
  mode: AudioFilterMode;
  boost: number;
}

interface Compression {
  threshold: number;
  knee: number;
  ratio: number;
  attack: number;
  release: number;
}

const LIMITER: Compression = { threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.08 };

const TUNING: Record<Exclude<AudioFilterMode, 'off'>, Compression & { makeUp: number }> = {
  // Gain, not compression: the track is quiet rather than uneven, so the
  // compressor is left wide open and only the make-up moves.
  boost: { threshold: 0, knee: 0, ratio: 1, attack: 0.01, release: 0.25, makeUp: 1.75 },
  standard: { threshold: -24, knee: 30, ratio: 4, attack: 0.01, release: 0.25, makeUp: 1.4 },
  // Below-unity make-up guarantees night is never louder than off/standard: it is
  // the quietest mode by design.
  night: { threshold: -28, knee: 20, ratio: 8, attack: 0.004, release: 0.25, makeUp: 0.9 },
};

function compress(node: DynamicsCompressorNode, to: Compression): void {
  node.threshold.value = to.threshold;
  node.knee.value = to.knee;
  node.ratio.value = to.ratio;
  node.attack.value = to.attack;
  node.release.value = to.release;
}

export function buildGraph(ctx: BaseAudioContext, source: MediaElementAudioSourceNode): Graph {
  const comp = ctx.createDynamicsCompressor();
  const gain = ctx.createGain();
  const boost = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  compress(limiter, LIMITER);
  comp.connect(gain);
  gain.connect(boost);
  limiter.connect(ctx.destination);
  return { source, comp, gain, boost, limiter };
}

/** Points the sound through the nodes `tone` asks for. Once a graph exists the
 *  element's audio always flows through it, so "off" is a straight source to boost wire
 *  rather than a teardown. The limiter only sits in the path while the boost is above
 *  unity, so a plain 100% is never coloured by it. */
export function routeGraph(graph: Graph, { mode, boost }: Tone, out: AudioNode): void {
  graph.source.disconnect();
  if (mode === 'off') {
    graph.source.connect(graph.boost);
  } else {
    compress(graph.comp, TUNING[mode]);
    graph.gain.gain.value = TUNING[mode].makeUp;
    graph.source.connect(graph.comp);
  }
  graph.boost.gain.value = boost;
  graph.boost.disconnect();
  graph.boost.connect(boost > 1 ? graph.limiter : out);
}
