import type { IconName } from '@kromatv/ui/kit/atoms/icon';
import type { Problem } from '#site/lib/problem';

/** A way on from a problem, the first one listed being the one to take. */
export type Way = 'sign-in' | 'setup' | 'home';

/** What the problem page says of a problem, and the ways on from it. */
export interface ProblemNotice {
  icon: IconName;
  title: string;
  hint: string;
  ways: readonly [Way, ...Way[]];
}

const NOTICES: Record<Problem, ProblemNotice> = {
  'sign-in-unavailable': {
    icon: 'lock',
    title: 'Sign-in is not set up yet',
    hint: 'This Lingua has no GitHub OAuth App to sign people in with. Whoever runs it adds one on the setup page.',
    ways: ['setup', 'home'],
  },
  'sign-in-expired': {
    icon: 'clock',
    title: 'This sign-in link expired',
    hint: 'A sign-in has ten minutes to come back from GitHub, in the browser that started it. Start again.',
    ways: ['sign-in', 'home'],
  },
  'sign-in-refused': {
    icon: 'brand-github',
    title: 'GitHub did not confirm the sign-in',
    hint: 'It was cancelled on GitHub, or GitHub refused it. Try again.',
    ways: ['sign-in', 'home'],
  },
};

const UNKNOWN: ProblemNotice = {
  icon: 'alert-triangle',
  title: 'Something went wrong',
  hint: 'Lingua could not finish what you asked. Start again from the home page.',
  ways: ['home'],
};

/** What to say of the problem `reason` names, or of one nobody named. */
export function problemNotice(reason: Problem | undefined): ProblemNotice {
  return reason ? NOTICES[reason] : UNKNOWN;
}
