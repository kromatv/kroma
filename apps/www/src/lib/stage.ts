export interface StageMatch {
  staticData: { stage?: true };
  status: string;
}

const STAGE = { 'data-theme': 'dark', className: 'stage' } as const;

const isStage = ({ staticData, status }: StageMatch) =>
  staticData.stage === true || status === 'notFound';

/** What makes a page a dark room, whatever ground the reader chose. Nothing, unless
 *  its route asked for one or the address leads nowhere. */
export function stageOf(matches: readonly StageMatch[]): typeof STAGE | undefined {
  return matches.length === 1 || matches.some(isStage) ? STAGE : undefined;
}
