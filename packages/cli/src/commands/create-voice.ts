import * as p from '@clack/prompts';

/** How `kroma create` tells what it did. */
export interface Voice {
  created: (id: string, where: string, files: number) => void;
  installing: (what: string) => (outcome: string) => void;
  next: (steps: string) => void;
}

/** Plain lines, for a run no one is asked anything in. */
export const PLAIN: Voice = {
  created: (id, where, files) => console.log(`created ${id} in ${where} (${files} files)`),
  installing: () => () => undefined,
  next: (steps) => console.log(steps),
};

export const GUIDED: Voice = {
  created: (id, where) => p.log.success(`${id} in ${where}`),
  installing(what) {
    const spinner = p.spinner();
    spinner.start(what);
    return (outcome) => spinner.stop(outcome);
  },
  next(steps) {
    p.note(steps, 'next');
    p.outro('done');
  },
};
