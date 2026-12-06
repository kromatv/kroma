const PROBLEMS = [
  'lights.pressLinkButton',
  'lights.bridgeUnreachable',
  'lights.notABridge',
  'lights.badAddress',
  'lights.privateAddress',
  'lights.televisionAbsent',
  'lights.televisionSilent',
  'lights.televisionDeclined',
] as const;

type Problem = (typeof PROBLEMS)[number] | 'lights.pairFailed';

/** The message that explains why pairing failed, from the key the server answered. */
export function pairingProblem(error: string): Problem {
  return PROBLEMS.find((problem) => problem === error) ?? 'lights.pairFailed';
}
